// Mide cuántos datos bajan de Supabase cuando la app está abierta.
//   node egress.mjs <original|refactor> reposo [minutos=10]        → consumo sin tocar nada
//   node egress.mjs <original|refactor> multiplicador [observadores=3] [--actor=admin|guia]
//        → una acción en una ventana (p. ej. "Confirmar tour") y lo que se descarga en las OTRAS ventanas
// Antes: la app debe estar arrancada (APP_URL, por defecto http://localhost:4173). Usa .auth/admin.json
// (y .auth/guia.json si --actor=guia; si no existe, te pide iniciar sesión y la guarda).
import fs from "node:fs";
import path from "node:path";
import { RAIZ, crearPregunta, guardar } from "./comun.mjs";

const [nombre, modo, arg1] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const opciones = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const APP_URL = process.env.APP_URL ?? "http://localhost:4173";
if (!["original", "refactor"].includes(nombre) || !["reposo", "multiplicador"].includes(modo)) {
  console.log("Uso: node egress.mjs <original|refactor> <reposo [minutos]|multiplicador [observadores] [--actor=admin|guia]>");
  process.exit(1);
}

const esSupabase = (u) => /supabase\.(co|in)\//.test(u);
const normalizar = (u) => {
  const x = new URL(u);
  return decodeURIComponent(x.pathname + x.search)
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id")
    .replace(/\d{4}-\d{2}-\d{2}(T[\d:.+Z]+)?/g, ":fecha");
};
const kb = (n) => +(n / 1024).toFixed(1);

// Cuenta peticiones y bytes de una página mientras `activo` sea true.
function medidor(page, etiqueta) {
  const m = { etiqueta, activo: false, peticiones: 0, bytesHttp: 0, bytesWs: 0, rutas: {}, porMinuto: [] };
  const minuto = () => {
    const i = Math.floor((Date.now() - (m.t0 ?? Date.now())) / 60000);
    return (m.porMinuto[i] ??= { peticiones: 0, bytes: 0 });
  };
  page.on("requestfinished", async (r) => {
    if (!m.activo || !esSupabase(r.url())) return;
    let bytes = 0;
    try { const s = await r.sizes(); bytes = s.responseBodySize + s.responseHeadersSize; } catch { /* cancelada */ }
    const k = `${r.method()} ${normalizar(r.url())}`;
    const ruta = (m.rutas[k] ??= { n: 0, bytes: 0 });
    ruta.n++; ruta.bytes += bytes;
    m.peticiones++; m.bytesHttp += bytes;
    const b = minuto(); b.peticiones++; b.bytes += bytes;
  });
  page.on("websocket", (ws) => {
    ws.on("framereceived", (f) => {
      if (!m.activo) return;
      const n = typeof f.payload === "string" ? Buffer.byteLength(f.payload) : f.payload.length;
      m.bytesWs += n;
      minuto().bytes += n;
    });
  });
  return {
    empezar() { m.activo = true; m.t0 = Date.now(); },
    parar() { m.activo = false; },
    resumen() {
      const top = Object.entries(m.rutas).sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 10)
        .map(([ruta, v]) => ({ ruta, llamadas: v.n, kb: kb(v.bytes) }));
      return {
        etiqueta, peticiones: m.peticiones, kbHttp: kb(m.bytesHttp), kbRealtime: kb(m.bytesWs),
        kbTotal: kb(m.bytesHttp + m.bytesWs), porMinuto: m.porMinuto.map((b, i) => ({ minuto: i + 1, peticiones: b?.peticiones ?? 0, kb: kb(b?.bytes ?? 0) })),
        top,
      };
    },
  };
}

async function contexto(navegador, estadoNombre, io) {
  const estado = path.join(RAIZ, ".auth", `${estadoNombre}.json`);
  const ctx = await navegador.newContext(fs.existsSync(estado) ? { storageState: estado } : {});
  if (!fs.existsSync(estado)) {
    const p = await ctx.newPage();
    await p.goto(APP_URL);
    await io.preguntar(`Inicia sesión como ${estadoNombre.toUpperCase()} en la ventana y pulsa Enter: `);
    fs.mkdirSync(path.dirname(estado), { recursive: true });
    await ctx.storageState({ path: estado });
    await p.close();
  }
  return ctx;
}

const { chromium } = await import("playwright");
const io = crearPregunta();
const navegador = await chromium.launch({ headless: false });
try {
  if (modo === "reposo") {
    const minutos = Number(arg1 ?? 10);
    const ctx = await contexto(navegador, "admin", io);
    const page = await ctx.newPage();
    const med = medidor(page, "reposo");
    await page.goto(APP_URL);
    await io.preguntar("Deja la app en el CALENDARIO. Cuando haya cargado del todo, pulsa Enter y no toques nada: ");
    med.empezar();
    console.log(`Midiendo ${minutos} min en reposo...`);
    await new Promise((r) => setTimeout(r, minutos * 60000));
    med.parar();
    const r = { modo, minutos, ...med.resumen() };
    guardar(nombre, "egress-reposo.json", r);
    console.log(`Reposo: ${r.peticiones} peticiones, ${r.kbTotal} KB (HTTP ${r.kbHttp} + Realtime ${r.kbRealtime}) en ${minutos} min.`);
    console.table(r.top);
  } else {
    const n = Number(arg1 ?? 3);
    const actor = opciones.actor === "guia" ? "guia" : "admin";
    const ctxObs = await contexto(navegador, "admin", io);
    const ctxAct = actor === "admin" ? ctxObs : await contexto(navegador, "guia", io);
    const observadores = [];
    for (let i = 0; i < n; i++) {
      const p = await ctxObs.newPage();
      observadores.push({ page: p, med: medidor(p, `observador ${i + 1}`) });
      await p.goto(APP_URL);
    }
    const pAct = await ctxAct.newPage();
    const medAct = medidor(pAct, `actor (${actor})`);
    await pAct.goto(APP_URL);
    await io.preguntar(`Hay ${n} ventanas OBSERVADORAS (admin) y 1 ACTORA (${actor}). Espera a que carguen y pulsa Enter: `);
    observadores.forEach((o) => o.med.empezar());
    medAct.empezar();
    await io.preguntar("Ahora, en la ventana ACTORA, haz UNA acción (por ejemplo confirmar un tour). Pulsa Enter cuando la veas terminada: ");
    console.log("Esperando 15 s a que lleguen los eventos de Realtime a las demás ventanas...");
    await new Promise((r) => setTimeout(r, 15000));
    observadores.forEach((o) => o.med.parar());
    medAct.parar();
    const obs = observadores.map((o) => o.med.resumen());
    const act = medAct.resumen();
    const totalObs = +obs.reduce((s, o) => s + o.kbTotal, 0).toFixed(1);
    const r = {
      modo, observadores: n, actor, accion: "1 acción en la ventana actora",
      actor_kb: act.kbTotal, observadores_kb_total: totalObs,
      kb_por_observador: +(totalObs / n).toFixed(1),
      multiplicador: act.kbTotal ? +(totalObs / act.kbTotal).toFixed(1) : null,
      detalle: { actor: act, observadores: obs },
    };
    guardar(nombre, "egress-multiplicador.json", r);
    console.log(`\nUna acción hizo bajar ${r.kb_por_observador} KB a CADA ventana abierta (${totalObs} KB en total con ${n}).`);
    console.log(`Con ${n} ventanas abiertas, la acción costó ${r.multiplicador ?? "?"}× lo que bajó la ventana que la hizo.`);
    console.log("Rutas que más bajaron en un observador:");
    console.table(obs[0].top);
    console.log("Para estimar el mes: kb_por_observador × usuarios conectados × acciones al día × 30.");
  }
} finally {
  io.cerrar();
  await navegador.close();
}
