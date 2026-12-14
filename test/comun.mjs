import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const RAIZ = path.dirname(fileURLToPath(import.meta.url));

export const dirInforme = (nombre) => {
  const d = path.join(RAIZ, "informes", nombre);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
export const guardar = (nombre, archivo, datos) =>
  fs.writeFileSync(path.join(dirInforme(nombre), archivo), JSON.stringify(datos, null, 2));
export const leer = (nombre, archivo) => {
  const f = path.join(RAIZ, "informes", nombre, archivo);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
};

export function ejecutar(comando, cwd) {
  const t = Date.now();
  const r = spawnSync(comando, { cwd, shell: true, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { codigo: r.status ?? 1, salida: `${r.stdout ?? ""}${r.stderr ?? ""}`, segundos: (Date.now() - t) / 1000 };
}

export function crearPregunta() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const lineas = rl[Symbol.asyncIterator]();
  return {
    async preguntar(texto) {
      process.stdout.write(texto);
      const { value, done } = await lineas.next();
      if (done) throw new Error("Entrada cerrada");
      return value.trim();
    },
    cerrar: () => rl.close(),
  };
}

export function archivos(dir, filtro = () => true) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.name === "node_modules") return [];
    return e.isDirectory() ? archivos(p, filtro) : filtro(p) ? [p] : [];
  });
}
