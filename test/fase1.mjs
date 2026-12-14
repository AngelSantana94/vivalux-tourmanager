// Fase 1: arranque y rendimiento.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawn, spawnSync } from "node:child_process";
import { RAIZ, archivos, crearPregunta, ejecutar, guardar, dirInforme } from "./comun.mjs";

const PUERTO = 4173; // el mismo para los dos proyectos: así se reutiliza la sesión
const URL_APP = `http://localhost:${PUERTO}`;

const PASOS = [
  "Carga inicial (se recarga sola la página)",
  "Abre el calendario en vista DÍA",
  "Cambia a vista SEMANA",
  "Cambia a vista MES",
  "Abre la ficha de un tour (apunta cuál y usa el mismo en los dos proyectos)",
  "Abre Guías y el perfil de un guía (el mismo en los dos)",
  "Abre Métricas",
  "Abre Directorio",
  "Abre Facturación",
];
// Estos pasos siempre consultan la base de datos: si no registran nada, se repiten.
const EXIGEN_PETICIONES = /^(Carga|Abre la ficha|Abre Guías|Abre Métricas|Abre Directorio|Abre Facturación)/;

function tipos(proyecto) {
  const cfg = fs.existsSync(path.join(proyecto, "tsconfig.app.json")) ? "tsconfig.app.json" : "tsconfig.json";
  const r = ejecutar(`npx tsc --noEmit -p ${cfg}`, proyecto);
  return { ...r, errores: (r.salida.match(/error TS\d+/g) ?? []).length };
}

function bundle(proyecto) {
  const lista = archivos(path.join(proyecto, "dist"), (f) => /\.(js|css)$/.test(f)).map((f) => {
    const b = fs.readFileSync(f);
    return { archivo: path.basename(f), kb: +(b.length / 1024).toFixed(1), gzipKb: +(zlib.gzipSync(b).length / 1024).toFixed(1) };
  });
  const suma = (k) => +lista.reduce((n, x) => n + x[k], 0).toFixed(1);
  return { totalKb: suma("kb"), totalGzipKb: suma("gzipKb"), chunks: lista.sort((a, b) => b.kb - a.kb) };
}

async function levantar(proyecto, comando) {
  const p = spawn(comando, { cwd: proyecto, shell: true, stdio: "ignore", detached: process.platform !== "win32" });
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (p.exitCode !== null) break;
    try { await fetch(URL_APP); return p; } catch { /* aún arrancando */ }
  }
  parar(p);
  throw new Error(`No arrancó: ${comando} (¿puerto ${PUERTO} ocupado?)`);
}
function parar(p) {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"]);
  else try { process.kill(-p.pid); } catch { /* ya parado */ }
}

// Quita ids, fechas y horas para poder comparar consultas entre ejecuciones.
const normalizar = (u) => {
  const x = new URL(u);
  return decodeURIComponent(x.pathname + x.search)
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id")
    .replace(/\d{4}-\d{2}-\d{2}(T[\d:.+Z]+)?/g, ":fecha");
};

async function sesion(pasos, titulo, io) {
  const { chromium } = await import("playwright");
  const estado = path.join(RAIZ, ".auth", "admin.json");
  const navegador = await chromium.launch({ headless: false });
  const ctx = await navegador.newContext(fs.existsSync(estado) ? { storageState: estado } : {});
  const page = await ctx.newPage();
  const consola = [];
  let actual = null;

  // "Failed to load resource" se omite: el fallo ya se anota abajo con su URL.
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !m.text().startsWith("Failed to load resource")) consola.push({ tipo: m.type(), texto: m.text().slice(0, 300) }); });
  page.on("pageerror", (e) => consola.push({ tipo: "pageerror", texto: e.message }));
  const esSupabase = (u) => /supabase\.(co|in)\//.test(u);
  page.on("request", (r) => {
    if (!actual || !esSupabase(r.url())) return;
    actual.inicio ??= Date.now();
    const k = `${r.method()} ${normalizar(r.url())}`;
    actual.peticiones[k] = (actual.peticiones[k] ?? 0) + 1;
    // Duplicada = misma petición exacta (con ids reales) a menos de 1 s de la anterior.
    const exacta = `${r.method()} ${r.url()}`;
    const antes = (actual.ultima ??= {})[exacta];
    if (antes && Date.now() - antes < 1000) actual.duplicadas = (actual.duplicadas ?? 0) + 1;
    actual.ultima[exacta] = Date.now();
  });
  page.on("requestfinished", async (r) => {
    if (!actual || !esSupabase(r.url())) return;
    actual.fin = Date.now();
    // Bytes que bajan por la red (cuerpo + cabeceras): la medida de egress desde el cliente.
    try {
      const s = await r.sizes();
      const k = `${r.method()} ${normalizar(r.url())}`;
      const bytes = s.responseBodySize + s.responseHeadersSize;
      actual.bytes = (actual.bytes ?? 0) + bytes;
      (actual.bytesPorRuta ??= {})[k] = ((actual.bytesPorRuta ??= {})[k] ?? 0) + bytes;
    } catch { /* petición cancelada */ }
  });
  page.on("requestfailed", (r) => { if (esSupabase(r.url())) {
    const motivo = r.failure()?.errorText ?? "";
    // ERR_ABORTED = cancelada al recargar o cambiar de pantalla: no cuenta como error.
    consola.push({ tipo: motivo.includes("ERR_ABORTED") ? "warning" : "peticion fallida", texto: `${motivo} ${normalizar(r.url())}` });
  } });
  // Errores HTTP de hosts ajenos (fotos de Google con 429, etc.) cuentan como aviso: no son del proyecto.
  page.on("response", (r) => { if (r.status() >= 400) consola.push({ tipo: esSupabase(r.url()) ? `HTTP ${r.status()}` : "warning", texto: `HTTP ${r.status()} ${new URL(r.url()).host}${normalizar(r.url())}` }); });

  console.log(`\n=== ${titulo} ===`);
  await page.goto(URL_APP);
  await io.preguntar("Inicia sesión como ADMIN si te lo pide. Cuando veas la app, pulsa Enter aquí: ");
  fs.mkdirSync(path.dirname(estado), { recursive: true });
  await ctx.storageState({ path: estado });

  const resultado = [];
  for (const [i, paso] of pasos.entries()) {
    for (;;) {
      await io.preguntar(`\nPaso ${i + 1}: ${paso}\n  Pulsa Enter AQUÍ y después haz la acción en el navegador: `);
      actual = { paso, peticiones: {} };
      if (i === 0) await page.reload();
      await io.preguntar("  Cuando haya terminado de cargar, pulsa Enter: ");
      const { inicio, fin, ultima, ...resto } = actual;
      const total = Object.values(resto.peticiones).reduce((x, y) => x + y, 0);
      resto.bytes ??= 0;
      resto.duplicadas ??= 0;
      resto.bytesPorRuta = Object.fromEntries(
        Object.entries(resto.bytesPorRuta ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 8));
      actual = null;
      if (!total && EXIGEN_PETICIONES.test(paso)) {
        const r = await io.preguntar("  No se registró ninguna consulta. Sal de esa pantalla y escribe r para repetir (Enter para seguir): ");
        if (r.toLowerCase() === "r") continue;
      }
      resultado.push({ ...resto, ms: inicio && fin ? fin - inicio : null, total });
      break;
    }
  }
  await navegador.close();
  return { pasos: resultado, consola };
}

export async function fase1(proyecto, nombre) {
  console.log("Comprobando tipos...");
  const t = tipos(proyecto);
  fs.writeFileSync(path.join(dirInforme(nombre), "tsc.log"), t.salida);
  console.log("Compilando...");
  const b = ejecutar("npm run build", proyecto);
  fs.writeFileSync(path.join(dirInforme(nombre), "build.log"), b.salida);

  const informe = {
    tsc: { ok: t.codigo === 0, errores: t.errores },
    build: { ok: b.codigo === 0, segundos: b.segundos, avisos: (b.salida.match(/warn(ing)?\b|\(!\)/gi) ?? []).length },
  };
  if (b.codigo !== 0) {
    guardar(nombre, "fase1.json", { ...informe, ok: false });
    console.log("El build falla. Mira build.log.");
    return false;
  }
  informe.bundle = bundle(proyecto);

  const io = crearPregunta();
  try {
    let server = await levantar(proyecto, `npx vite preview --port ${PUERTO} --strictPort`);
    try { informe.rendimiento = await sesion(PASOS, "Rendimiento (build de producción)", io); }
    finally { parar(server); }
    await new Promise((r) => setTimeout(r, 2000));
    server = await levantar(proyecto, `npx vite --port ${PUERTO} --strictPort`);
    try { informe.desarrollo = await sesion(PASOS.slice(0, 5), "Avisos de React (modo desarrollo)", io); }
    finally { parar(server); }
  } finally { io.cerrar(); }

  const erroresConsola = [...informe.rendimiento.consola, ...informe.desarrollo.consola].filter((c) => c.tipo !== "warning").length;
  informe.erroresConsola = erroresConsola;
  informe.ok = informe.tsc.ok && informe.build.ok && erroresConsola === 0;
  guardar(nombre, "fase1.json", informe);
  return informe.ok;
}