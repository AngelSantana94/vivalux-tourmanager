// Matriz de permisos: qué puede hacer cada rol sobre cada tabla y cada RPC.
//   node permisos.mjs <nombre> --entorno-de-pruebas [--escribir]
//   node permisos.mjs diff <nombreA> <nombreB>
// <nombre> es libre ("antes", "despues"...). Variables de entorno necesarias:
//   SUPABASE_URL, SUPABASE_ANON_KEY
//   ADMIN_EMAIL/ADMIN_PASS, GUIA_EMAIL/GUIA_PASS, GUIA2_EMAIL/GUIA2_PASS   (guía 2 = sin tours)
// Seguridad: usa SOLO un proyecto de pruebas. Sin --escribir solo llama a RPC de lectura.
// Las tablas se prueban con SELECT (limit 1) y con un INSERT vacío `{}` (solo en tablas con columnas
// obligatorias, donde nunca crea filas; las demás se omiten): 42501 = denegado por RLS; 23xxx/22xxx = pasó RLS y falló por datos.
import fs from "node:fs";
import path from "node:path";
import { RAIZ, dirInforme, leer, guardar } from "./comun.mjs";

const args = process.argv.slice(2);
if (args[0] === "diff") {
  const [a, b] = [leer(args[1], "permisos.json"), leer(args[2], "permisos.json")];
  if (!a || !b) { console.log("Falta permisos.json en alguna de las dos carpetas."); process.exit(1); }
  let n = 0;
  for (const k of new Set([...Object.keys(a.celdas), ...Object.keys(b.celdas)]))
    if (a.celdas[k] !== b.celdas[k]) { n++; console.log(`${k}\n   ${args[1]}: ${a.celdas[k] ?? "-"}\n   ${args[2]}: ${b.celdas[k] ?? "-"}`); }
  console.log(n ? `\n${n} celdas cambian.` : "Sin cambios: la matriz es idéntica.");
  process.exit(n ? 2 : 0);
}

const nombre = args.find((a) => !a.startsWith("--"));
const escribir = args.includes("--escribir");
if (!nombre || !args.includes("--entorno-de-pruebas")) {
  console.log("Uso: node permisos.mjs <nombre> --entorno-de-pruebas [--escribir]\n(Confirma con esa opción que SUPABASE_URL es un proyecto de PRUEBAS.)");
  process.exit(1);
}
const { SUPABASE_URL: URL_, SUPABASE_ANON_KEY: ANON } = process.env;
if (!URL_ || !ANON) { console.log("Faltan SUPABASE_URL y SUPABASE_ANON_KEY."); process.exit(1); }
console.log(`Proyecto: ${URL_}  (${escribir ? "CON" : "sin"} RPC de escritura)`);

const esquema = JSON.parse(fs.readFileSync(path.join(RAIZ, "esquema.json"), "utf8"));
const LECTURA = new Set([
  "get_visible_guides", "is_admin", "is_tour_guide", "current_guide_id", "check_email_registered", "norm_name",
  "resolve_directory_id", "tour_attachment_requirements", "open_support_tickets_count", "notif_tour_data",
  "get_official_cities", "get_tour_guides", "tours_needing_no_guide_alert", "admin_get_directory",
  "admin_get_not_duplicates", "admin_get_operator_attachment_rules", "admin_get_operator_rates",
  "admin_directory_item_usage",
]);
const NIL = "00000000-0000-0000-0000-000000000000";

function valor(a) {
  const n = a.name;
  if (a.tipo.endsWith("[]")) return [];
  if (a.tipo === "boolean") return false;
  if (a.tipo === "number") return 0;
  if (a.tipo === "Json") return n === "p_rates" || n === "p_rules" || n === "p_items" ? [] : {};
  if (n === "p_kind") return "operator";
  if (n === "p_email") return "x@invalid.example";
  if (/^p_from$|date|^p_anio$/.test(n)) return "2026-11-01";
  if (/(^|_)(id|keep|remove|a|b)$/.test(n)) return NIL;
  return "x";
}

async function entrar(email, pass) {
  if (!email || !pass) return null;
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: ANON, "content-type": "application/json" },
    body: JSON.stringify({ email, password: pass }),
  });
  const j = await r.json();
  if (!j.access_token) { console.log(`No se pudo entrar con ${email}: ${j.error_description ?? j.msg ?? r.status}`); return null; }
  return j.access_token;
}

const roles = {
  anon: ANON,
  guia: await entrar(process.env.GUIA_EMAIL, process.env.GUIA_PASS),
  guia2: await entrar(process.env.GUIA2_EMAIL, process.env.GUIA2_PASS),
  admin: await entrar(process.env.ADMIN_EMAIL, process.env.ADMIN_PASS),
};
const activos = Object.entries(roles).filter(([, t]) => t);
console.log(`Roles probados: ${activos.map(([r]) => r).join(", ")}`);

async function llamar(token, metodo, ruta, cuerpo, extra = {}) {
  const r = await fetch(`${URL_}${ruta}`, {
    method: metodo,
    headers: { apikey: ANON, authorization: `Bearer ${token}`, "content-type": "application/json", ...extra },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch { /* sin cuerpo */ }
  return { status: r.status, j, rango: r.headers.get("content-range") };
}

const celdas = {};
const lineas = [];
const DENEGADO_LOGICA = /no autoriz|not authori|forbidden|permission|permiso|solo (la )?(coordinador|admin)|admin/i;

for (const { nombre: t, insertSeguro } of esquema.tablas) {
  for (const [rol, token] of activos) {
    const s = await llamar(token, "GET", `/rest/v1/${t}?select=*&limit=1`, undefined, { prefer: "count=exact" });
    const visibles = s.rango?.split("/")[1];
    celdas[`tabla ${t} · select · ${rol}`] =
      s.status === 200 ? `ve ${visibles ?? "?"} filas` : `${s.status} ${s.j?.code ?? ""}`.trim();
    if (!insertSeguro) { celdas[`tabla ${t} · insert · ${rol}`] = "omitido (sin columnas obligatorias: crearía una fila vacía)"; continue; }
    const i = await llamar(token, "POST", `/rest/v1/${t}`, {}, { prefer: "return=minimal" });
    const code = i.j?.code ?? "";
    celdas[`tabla ${t} · insert · ${rol}`] =
      i.status === 201 ? "INSERTÓ UNA FILA (!)" : code === "42501" || i.status === 401 || i.status === 403 ? "denegado" : `permitido (falló: ${code || i.status})`;
  }
}

for (const f of esquema.funciones) {
  if (!LECTURA.has(f.nombre) && !escribir) {
    for (const [rol] of activos) celdas[`rpc ${f.nombre} · ${rol}`] = "omitido (puede escribir; usa --escribir en pruebas)";
    continue;
  }
  const cuerpo = Object.fromEntries(f.args.filter((a) => !a.opcional).map((a) => [a.name, valor(a)]));
  for (const [rol, token] of activos) {
    const r = await llamar(token, "POST", `/rest/v1/rpc/${f.nombre}`, cuerpo);
    const msg = String(r.j?.message ?? "").slice(0, 70);
    celdas[`rpc ${f.nombre} · ${rol}`] =
      r.status === 200 || r.status === 204 ? "permitido"
      : r.status === 401 || r.status === 403 || r.j?.code === "42501" ? `denegado (${r.status})`
      : DENEGADO_LOGICA.test(msg) ? `denegado por lógica: ${msg}` : `permitido (falló: ${r.status} ${msg})`;
  }
}

guardar(nombre, "permisos.json", { fecha: new Date().toISOString(), roles: activos.map(([r]) => r), celdas });
const recursos = [...new Set(Object.keys(celdas).map((k) => k.split(" · ").slice(0, -1).join(" · ")))];
const md = ["| Recurso | " + activos.map(([r]) => r).join(" | ") + " |", "| --- |" + activos.map(() => " --- |").join("")];
for (const rec of recursos) md.push(`| ${rec} | ${activos.map(([r]) => celdas[`${rec} · ${r}`] ?? "-").join(" | ")} |`);
fs.writeFileSync(path.join(dirInforme(nombre), "permisos.md"), md.join("\n"));

// Hallazgos que no esperan comparación: se avisan ya.
const alertas = Object.entries(celdas).filter(([k, v]) =>
  (k.startsWith("rpc admin_") && /· (anon|guia|guia2)$/.test(k) && v.startsWith("permitido")) ||
  (/· anon$/.test(k) && k.startsWith("tabla") && /select|insert/.test(k) && (/ve [1-9]/.test(v) || v.startsWith("permitido") || v.startsWith("INSERTÓ"))) ||
  v.startsWith("INSERTÓ"));
console.log(`\nMatriz guardada en informes/${nombre}/permisos.md (${Object.keys(celdas).length} celdas).`);
if (alertas.length) { console.log("\nRevisar a mano (posible permiso de más):"); alertas.forEach(([k, v]) => console.log(`  ${k}: ${v}`)); }
