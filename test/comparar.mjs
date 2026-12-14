// Junta los informes de "original" y "refactor" en informes/comparacion.md
import fs from "node:fs";
import path from "node:path";
import { RAIZ, leer } from "./comun.mjs";
import { CASOS } from "./casos.mjs";

export function comparar() {
  const [a, b] = ["original", "refactor"].map((n) => ({
    f1: leer(n, "fase1.json"), f2: leer(n, "fase2.json"), f3: leer(n, "fase3.json"),
  }));
  const kb = (n) => (typeof n === "number" ? +(n / 1024).toFixed(1) : undefined);
  const v = (x) => (x === undefined || x === null ? "-" : Array.isArray(x) ? x.length : x);
  const out = ["# Comparación original / refactor", ""];
  const tabla = (titulo, filas) => out.push(`## ${titulo}`, "", "| Medida | Original | Refactor |", "| --- | --- | --- |",
    ...filas.map(([n, x, y]) => `| ${n} | ${v(x)} | ${v(y)} |`), "");

  tabla("Fase 1", [
    ["Errores de tipos", a.f1?.tsc.errores, b.f1?.tsc.errores],
    ["Build correcto", a.f1?.build.ok, b.f1?.build.ok],
    ["Avisos de build", a.f1?.build.avisos, b.f1?.build.avisos],
    ["Bundle KB", a.f1?.bundle?.totalKb, b.f1?.bundle?.totalKb],
    ["Bundle gzip KB", a.f1?.bundle?.totalGzipKb, b.f1?.bundle?.totalGzipKb],
    ["Errores de consola", a.f1?.erroresConsola, b.f1?.erroresConsola],
    ...(a.f1?.rendimiento?.pasos ?? b.f1?.rendimiento?.pasos ?? []).flatMap((p, i) => [
      [`Paso ${i + 1}: peticiones`, a.f1?.rendimiento?.pasos[i]?.total, b.f1?.rendimiento?.pasos[i]?.total],
      [`Paso ${i + 1}: ms`, a.f1?.rendimiento?.pasos[i]?.ms, b.f1?.rendimiento?.pasos[i]?.ms],
      [`Paso ${i + 1}: KB recibidos`, kb(a.f1?.rendimiento?.pasos[i]?.bytes), kb(b.f1?.rendimiento?.pasos[i]?.bytes)],
      [`Paso ${i + 1}: peticiones duplicadas (<1 s)`, a.f1?.rendimiento?.pasos[i]?.duplicadas, b.f1?.rendimiento?.pasos[i]?.duplicadas],
    ]),
  ]);

  out.push("### Consultas que difieren", "");
  for (const [i, p] of (a.f1?.rendimiento?.pasos ?? []).entries()) {
    const q = b.f1?.rendimiento?.pasos[i];
    if (!q) continue;
    for (const k of new Set([...Object.keys(p.peticiones), ...Object.keys(q.peticiones)]))
      if (p.peticiones[k] !== q.peticiones[k]) out.push(`- Paso ${i + 1}: ${p.peticiones[k] ?? 0} → ${q.peticiones[k] ?? 0} \`${k}\``);
  }

  const claves = Object.keys(a.f2 ?? b.f2 ?? {}).filter((k) => k !== "ok");
  out.push("");
  tabla("Fase 2 (las reglas 3, 4 y 7 no aplican al original)", claves.map((k) => [k, a.f2?.[k], b.f2?.[k]]));
  tabla("Fase 3", CASOS.map(([id]) => [id, a.f3?.casos[id]?.estado, b.f3?.casos[id]?.estado]));

  const f = path.join(RAIZ, "informes", "comparacion.md");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, out.join("\n"));
  console.log(`Creado ${f}`);
}
