// Fase 3: comportamiento. Página local para anotar cada caso; guarda al momento.
import http from "node:http";
import { guardar, leer } from "./comun.mjs";
import { CASOS } from "./casos.mjs";

const PUERTO = 4500;

const PAGINA = `<!doctype html><meta charset="utf-8"><title>Pruebas de comportamiento</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:light dark}
body{font:15px system-ui,sans-serif;max-width:760px;margin:0 auto;padding:20px}
header{position:sticky;top:0;background:Canvas;padding:8px 0;border-bottom:1px solid #8884}
article{border:1px solid #8884;border-left-width:6px;border-radius:12px;padding:14px;margin:12px 0}
article.o{border-left-color:#10b981}article.f{border-left-color:#e11d48}article.s{border-left-color:#f59e0b}
small{opacity:.65}.w{color:#d97706;font-weight:700}p{margin:8px 0}
button{font:inherit;padding:6px 14px;margin-right:6px;border-radius:8px;border:1px solid #8886;cursor:pointer}
button.on{background:CanvasText;color:Canvas}
textarea{box-sizing:border-box;width:100%;margin-top:8px;font:inherit;border-radius:8px;padding:6px}
</style>
<header><b id="titulo"></b> <span id="progreso"></span> <button id="fin">Terminar</button></header>
<p>Para cada caso: hazlo en la app, mira el resultado y pulsa un botón. En la nota escribe lo que viste.
Los marcados <span class="w">ESCRIBE</span> cambian datos: usa registros de prueba.</p>
<main></main>
<script>
const main = document.querySelector("main");
let hechos = {};
const el = (tag, texto, padre, clase) => {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  if (clase) e.className = clase;
  padre?.append(e);
  return e;
};
const progreso = (total) => {
  const v = Object.values(hechos).map((h) => h.estado);
  document.querySelector("#progreso").textContent =
    v.filter(Boolean).length + " de " + total + " · " + v.filter((x) => x === "f").length + " fallos";
};
fetch("/datos").then((r) => r.json()).then(({ nombre, casos, guardados, referencia }) => {
  hechos = guardados;
  document.querySelector("#titulo").textContent = "Proyecto: " + nombre;
  for (const [id, rol, escribe, accion, apuntar] of casos) {
    const h = (hechos[id] ??= { estado: "", nota: "" });
    const a = el("article", "", main, h.estado);
    el("small", id + " · entra como " + rol + " ", a);
    if (escribe) el("span", "ESCRIBE", a, "w");
    el("p", "Haz: " + accion, a);
    el("p", "Comprueba: " + apuntar, a);
    const ref = referencia?.[id];
    if (ref) el("p", "En el original: " + ({ o: "correcto", f: "fallo", s: "saltado" }[ref.estado] ?? "-") + ". " + ref.nota, a);
    const botones = [["o", "Correcto"], ["f", "Fallo"], ["s", "Saltar"]].map(([v, t]) => {
      const b = el("button", t, a, h.estado === v ? "on" : "");
      b.onclick = () => {
        h.estado = v;
        a.className = v;
        botones.forEach((x) => (x.className = x === b ? "on" : ""));
        salvar(casos.length);
      };
      return b;
    });
    const nota = el("textarea", "", a);
    nota.placeholder = "Nota: lo que observaste";
    nota.value = h.nota;
    nota.onchange = () => { h.nota = nota.value; salvar(casos.length); };
  }
  progreso(casos.length);
});
async function salvar(total) {
  progreso(total);
  const r = await fetch("/guardar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(hechos) })
    .catch(() => null);
  if (!r?.ok) alert("No se pudo guardar: ¿sigue abierta la consola?");
}
document.querySelector("#fin").onclick = async () => {
  await fetch("/fin", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  document.body.textContent = "Guardado. Puedes cerrar esta pestaña.";
};
</script>`;

export async function fase3(_proyecto, nombre) {
  let hechos = leer(nombre, "fase3.json")?.casos ?? {};
  const referencia = nombre === "original" ? null : leer("original", "fase3.json")?.casos;
  const superada = () => CASOS.every(([id]) => hechos[id]?.estado === "o");

  await new Promise((terminar, fallar) => {
    const server = http.createServer((req, res) => {
      const responder = (cuerpo, tipo = "application/json") => {
        res.writeHead(200, { "content-type": `${tipo}; charset=utf-8` });
        res.end(cuerpo);
      };
      if (req.method === "GET" && req.url === "/") return responder(PAGINA, "text/html");
      if (req.method === "GET" && req.url === "/datos")
        return responder(JSON.stringify({ nombre, casos: CASOS, guardados: hechos, referencia }));
      // Exigir JSON impide que otra web escriba aquí.
      if (req.method !== "POST" || req.headers["content-type"] !== "application/json") return res.writeHead(404).end();
      let cuerpo = "";
      req.setEncoding("utf8");
      req.on("data", (d) => (cuerpo += d));
      req.on("end", () => {
        if (req.url === "/guardar") {
          hechos = JSON.parse(cuerpo);
          guardar(nombre, "fase3.json", { ok: superada(), casos: hechos });
          return responder("{}");
        }
        responder("{}");
        server.close(terminar);
        server.closeAllConnections();
      });
    });
    server.on("error", fallar);
    server.listen(PUERTO, "127.0.0.1", () => console.log(`Abre http://localhost:${PUERTO} en el navegador.`));
  });
  return superada();
}