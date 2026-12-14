// Uso: node pruebas.mjs <original|refactor> <1|2|3> <ruta del proyecto> [--forzar]
//      node pruebas.mjs comparar
import fs from "node:fs";
import path from "node:path";
import { leer } from "./comun.mjs";
import { fase1 } from "./fase1.mjs";
import { fase2 } from "./fase2.mjs";
import { fase3 } from "./fase3.mjs";
import { comparar } from "./comparar.mjs";

const [nombre, fase, ruta] = process.argv.slice(2);
const uso = () => { console.log("node pruebas.mjs <original|refactor> <1|2|3> <ruta> [--forzar]\nnode pruebas.mjs comparar"); process.exit(1); };

if (nombre === "comparar") comparar();
else {
  if (!["original", "refactor"].includes(nombre) || !["1", "2", "3"].includes(fase) || !ruta) uso();
  const proyecto = path.resolve(ruta);
  if (!fs.existsSync(path.join(proyecto, "package.json"))) { console.log(`No hay package.json en ${proyecto}`); process.exit(1); }

  // En el refactor no se avanza si la fase anterior no pasó. El original es la referencia.
  const previa = Number(fase) - 1;
  if (nombre === "refactor" && previa && !process.argv.includes("--forzar") && !leer(nombre, `fase${previa}.json`)?.ok) {
    console.log(`La fase ${previa} del refactor no está superada. Arréglala o usa --forzar.`);
    process.exit(1);
  }
  const ok = await [fase1, fase2, fase3][fase - 1](proyecto, nombre);
  console.log(`\nFase ${fase} (${nombre}): ${ok ? "SUPERADA" : "CON HALLAZGOS"}. Informes en informes/${nombre}/`);
  process.exitCode = ok ? 0 : 2;
}
