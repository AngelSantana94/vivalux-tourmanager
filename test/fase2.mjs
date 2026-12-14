// Fase 2: estructura, limpieza y secretos.
import fs from "node:fs";
import path from "node:path";
import { archivos, ejecutar, guardar, dirInforme } from "./comun.mjs";

const SECRETOS = [
  ["Clave de Google/Gemini", /AIza[0-9A-Za-z_-]{30,}/],
  ["Clave secreta tipo sk-", /\bsk-[A-Za-z0-9_-]{20,}/],
  ["Clave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["JWT service_role", /eyJ[\w-]+\.(?=[\w-]*c2VydmljZV9yb2xl)[\w-]+\.[\w-]+/],
  ["Correo Gmail en el código", /[\w.+-]+@gmail\.com/],
];

const hojas = (o, p = "") =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? hojas(v, `${p}${k}.`) : [`${p}${k}`]));

export async function fase2(proyecto, nombre) {
  const src = path.join(proyecto, "src");
  const rel = (f) => path.relative(src, f).replaceAll("\\", "/");
  const codigo = archivos(src, (f) => /\.tsx?$/.test(f) && !f.endsWith("database.types.ts"))
    .map((f) => ({ f: rel(f), t: fs.readFileSync(f, "utf8") }));

  const r = {
    archivos: codigo.length,
    vacios: codigo.filter((c) => !c.t.trim()).map((c) => c.f),
    regla3_profundidad: codigo.filter((c) => c.f.startsWith("features/") && c.f.split("/").length > 5).map((c) => c.f),
    regla4_entrañas: [],
    regla5_mas300: [],
    regla5_mas500: [],
    regla6_supabaseFueraDeAdapter: [],
    regla7_sharedImportaFeatures: [],
    regla8_casts: [],
    secretos: [],
    i18n: [],
  };

  for (const { f, t } of codigo) {
    const lineas = t.split("\n").length;
    if (lineas > 500) r.regla5_mas500.push(`${f} (${lineas})`);
    else if (lineas > 300) r.regla5_mas300.push(`${f} (${lineas})`);
    if (!/\.adapter\.ts$/.test(f) && !f.startsWith("lib/") && /\bsupabase\s*\.\s*(from|rpc|auth|storage|functions|channel)\b|\bfetch\(/.test(t))
      r.regla6_supabaseFueraDeAdapter.push(f);
    if (/as unknown as|\bas any\b|:\s*any\b|no-explicit-any/.test(t)) r.regla8_casts.push(f);

    for (const [, spec] of t.matchAll(/(?:from\s+|import\(\s*|import\s+)["'](\.[^"']+)["']/g)) {
      const destino = path.posix.normalize(path.posix.join(path.posix.dirname(f), spec)).split("/");
      if (destino[0] !== "features") continue;
      if (f.startsWith("shared/")) r.regla7_sharedImportaFeatures.push(`${f} -> ${spec}`);
      const propia = f.startsWith("features/") ? f.split("/")[1] : null;
      if (destino[1] !== propia && destino.length > 2 && destino[2] !== "index")
        r.regla4_entrañas.push(`${f} -> ${spec}`);
    }
  }

  // Secretos en el código y en lo que se publica (no se imprime el valor).
  for (const f of [...archivos(src), ...archivos(path.join(proyecto, "dist"), (x) => /\.(js|html)$/.test(x))]) {
    if (/\.(png|jpe?g|gif|webp|woff2?|ttf)$/i.test(f)) continue;
    const t = fs.readFileSync(f, "utf8");
    for (const [tipo, re] of SECRETOS)
      if (re.test(t)) r.secretos.push(`${tipo}: ${path.relative(proyecto, f).replaceAll("\\", "/")}`);
  }

  // i18n: las mismas claves en es, en y nl.
  const grupos = {};
  for (const f of archivos(path.join(src, "i18n"), (x) => x.endsWith(".json"))) {
    const m = rel(f).match(/(?:^|\/)(es|en|nl)\/(.+\.json)$/);
    if (m) (grupos[m[2]] ??= {})[m[1]] = new Set(hojas(JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""))));
  }
  for (const [ns, idiomas] of Object.entries(grupos)) {
    const todas = new Set(Object.values(idiomas).flatMap((s) => [...s]));
    for (const l of ["es", "en", "nl"]) {
      const faltan = [...todas].filter((k) => !idiomas[l]?.has(k));
      if (faltan.length) r.i18n.push(`${l}/${ns}: faltan ${faltan.length} (${faltan.slice(0, 3).join(", ")})`);
    }
  }
  r.i18nNamespaces = Object.keys(grupos).length;

  console.log("Buscando ciclos (madge) y código sin uso (knip)...");
  const ciclos = ejecutar("npx --yes madge@8.0.0 --circular --extensions ts,tsx --ts-config " +
    (fs.existsSync(path.join(proyecto, "tsconfig.app.json")) ? "tsconfig.app.json" : "tsconfig.json") + " src", proyecto);
  fs.writeFileSync(path.join(dirInforme(nombre), "ciclos.log"), ciclos.salida);
  const knip = ejecutar("npx --yes knip@5.64.0", proyecto);
  fs.writeFileSync(path.join(dirInforme(nombre), "knip.log"), knip.salida);
  r.hayCiclos = ciclos.codigo !== 0;
  r.knipConHallazgos = knip.codigo !== 0;

  const graves = ["vacios", "regla3_profundidad", "regla4_entrañas", "regla6_supabaseFueraDeAdapter", "regla7_sharedImportaFeatures", "secretos", "i18n"];
  r.ok = graves.every((k) => r[k].length === 0) && !r.hayCiclos;
  guardar(nombre, "fase2.json", r);
  for (const [k, v] of Object.entries(r)) if (Array.isArray(v)) console.log(`  ${k}: ${v.length}`);
  console.log(`  ciclos: ${r.hayCiclos ? "SÍ (ciclos.log)" : "no"}`);
  return r.ok;
}
