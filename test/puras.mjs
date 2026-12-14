// Compara funciones puras del original y del refactor con las mismas entradas.
//   node puras.mjs <ruta src original> <ruta src refactor>
// Ejemplo: node puras.mjs "C:\ruta\original\src" "C:\ruta\vivalux-prueba\src"
// Necesita: npm install   (esbuild está en devDependencies)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { PARES } from "./puras.casos.mjs";
import { guardar } from "./comun.mjs";

const [srcA, srcB] = process.argv.slice(2).map((p) => p && path.resolve(p));
if (!srcA || !srcB) { console.log("Uso: node puras.mjs <src original> <src refactor>"); process.exit(1); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "puras-"));
const cache = new Map();
let contador = 0; // se incrementa antes de esperar nada: dos cargas a la vez no pueden compartir archivo
async function cargar(raiz, rel) {
  const entrada = path.join(raiz, rel);
  if (!fs.existsSync(entrada)) return { error: `no existe ${rel}` };
  if (cache.has(entrada)) return cache.get(entrada);
  const salida = path.join(tmp, `${contador++}.mjs`);
  try {
    await build({ entryPoints: [entrada], outfile: salida, bundle: true, format: "esm", platform: "node",
      packages: "external", logLevel: "silent", define: { "import.meta.env": "{}" } });
    const m = { modulo: await import(pathToFileURL(salida).href) };
    cache.set(entrada, m); return m;
  } catch (e) { const r = { error: `no se pudo cargar ${rel}: ${String(e.message).split("\n")[0]}` }; cache.set(entrada, r); return r; }
}

// Valores comparables: Set/Map/undefined/NaN se vuelven texto estable.
const estable = (v) => JSON.stringify(v, (_, x) =>
  x instanceof Set ? { __set: [...x].sort() } : x instanceof Map ? { __map: [...x] } :
  x === undefined ? "__undefined__" : typeof x === "number" && Number.isNaN(x) ? "__NaN__" :
  typeof x === "function" ? "__fn__" : x);
const ejecutar = (fn, args) => {
  try { return { ok: estable(fn(...structuredClone(args))) }; }
  catch (e) { return { lanza: String(e?.message ?? e) }; }
};

const informe = [];
let fallos = 0;
for (const par of PARES) {
  const [mA, mB] = await Promise.all([cargar(srcA, par.a[0]), cargar(srcB, par.b[0])]);
  const fila = { par: par.nombre, casos: par.entradas.length, diferencias: [], aviso: null };
  const fa = mA.modulo?.[par.a[1]], fb = mB.modulo?.[par.b[1]];
  if (typeof fa !== "function" || typeof fb !== "function") {
    fila.aviso = [mA.error, mB.error, typeof fa !== "function" && !mA.error && `original sin export ${par.a[1]}`, typeof fb !== "function" && !mB.error && `refactor sin export ${par.b[1]}`].filter(Boolean).join(" · ");
  } else {
    for (const args of par.entradas) {
      const x = ejecutar(fa, args), y = ejecutar(fb, args);
      if (JSON.stringify(x) !== JSON.stringify(y)) fila.diferencias.push({ entrada: estable(args), original: x, refactor: y });
    }
  }
  fallos += fila.diferencias.length + (fila.aviso ? 1 : 0);
  informe.push(fila);
  const estado = fila.aviso ? `SIN COMPARAR (${fila.aviso})` : fila.diferencias.length ? `${fila.diferencias.length} DIFERENCIAS` : "igual";
  console.log(`${fila.diferencias.length || fila.aviso ? "✗" : "✓"} ${par.nombre} (${par.entradas.length} casos): ${estado}`);
  fila.diferencias.slice(0, 3).forEach((d) => console.log(`    entrada ${d.entrada}\n      original: ${JSON.stringify(d.original)}\n      refactor: ${JSON.stringify(d.refactor)}`));
}
guardar("comparacion", "puras.json", { fecha: new Date().toISOString(), informe });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fallos ? `\n${fallos} hallazgos. Detalle en informes/comparacion/puras.json` : "\nTodas las funciones comparadas dan el mismo resultado.");
process.exitCode = fallos ? 2 : 0;
