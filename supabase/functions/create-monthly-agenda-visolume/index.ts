import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { JWT } from "npm:google-auth-library@9.1.0";
import { createClient } from "npm:@supabase/supabase-js@2";

// ═══════════════════════════════════════════════════════════════════════════
// create-monthly-agenda-visolume
//
// Crea la pestaña "<Mes> <año>" (p. ej. "Noviembre 2026") del Sheet de VISOLUME
// duplicando la del mes anterior (cabeceras, estilos, formato condicional,
// columnas ocultas...), vacía TODOS los datos y deja los desplegables de guías
// apuntando a la lista 'Guías BD' sin ningún nombre marcado.
//
// Llamadas:
//  · Cron (día 15)  → sin cuerpo: crea el mes SIGUIENTE (hora de Bruselas).
//  · App (admin)    → { "year": 2027, "month": 1 } crea justo ese mes.
//  · { ..., "dryRun": true } solo informa de lo que haría.
//
// Diferencias con la de Bespoke (create-monthly-agenda):
//  · Otro Sheet (VISOLUME_SPREADSHEET_ID) y otra pestaña de guías ('Guías BD').
//  · Nombre SIEMPRE con año; solo cuentan las pestañas oficiales (>= Oct 2026).
//    Las antiguas ("Septiembre 2026", "Mayo´26"...) se ignoran.
//  · NO se conservan columnas con fórmulas: en Visolume las fórmulas
//    (=185*2, =15*2+25...) son importes escritos a mano en cada fila, así que
//    se vacía todo desde la fila 2.
//  · Se desmarcan casillas (col. A) y se quitan combinaciones (Club de los 60),
//    tachados y enlaces de fotos heredados.
//
// Si cambias las reglas de nombre/oficiales, cámbialas también en
// sync-google-sheets-visolume (tabNameForDate / isOfficialTab) y en el
// Apps Script (isAgendaTab_).
// ═══════════════════════════════════════════════════════════════════════════

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

// Primera pestaña oficial (igual que en la sync y el Apps Script).
const FIRST_OFFICIAL_KEY = 202610;

const DEFAULT_SPREADSHEET_ID = "1dZrkTJ0dKZ0ROy94jx_W7Ie8xiuCWAhtm-bwYwH-NGw";

// Tienen que coincidir con la sync y el Apps Script.
const GUIDE_LIST_TAB = "Guías BD";
const GUIDE_LIST_MAX_ROWS = 500;

const keyOf = (y: number, m: number) => y * 100 + m;
const tabTitle = (y: number, m: number) => `${MESES[m - 1]} ${y}`;
const quoteTab = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

const stripAccents = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// "Octubre 2026" -> {2026, 10}. Solo pestañas oficiales; el resto, null.
function parseOfficialTab(title: string): { y: number; m: number } | null {
  const mt = title.trim().match(/^(\S+) (\d{4})$/);
  if (!mt) return null;
  const idx = MESES.findIndex((n) => stripAccents(n) === stripAccents(mt[1]));
  if (idx === -1) return null;
  const y = parseInt(mt[2], 10);
  if (keyOf(y, idx + 1) < FIRST_OFFICIAL_KEY) return null;
  return { y, m: idx + 1 };
}

function todayInBrussels(): { y: number; m: number } {
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" })
    .format(new Date()); // YYYY-MM-DD
  return { y: +iso.slice(0, 4), m: +iso.slice(5, 7) };
}

// Clave de cabecera: sin tildes, minúsculas y sin signos (igual que el Apps
// Script): " Back Up 1" -> "backup1", "Guía Lead" -> "guialead".
const hkey = (v: unknown) =>
  stripAccents(String(v ?? "")).replace(/[^a-z0-9]/g, "");

const GUIDE_KEYS = new Set([
  "guialead",
  "guialocal1",
  "guialocal2",
  "guialocal3",
  "backup1",
  "backup2",
  "backup3",
]);

// Petición a Google con reintento si hay límite de cuota (429) o error 5xx.
async function gfetch(
  url: string,
  init: RequestInit,
  tries = 4,
): Promise<Response> {
  let wait = 1000;
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, init);
    if ((res.status !== 429 && res.status < 500) || i === tries - 1) {
      return res;
    }
    await new Promise((r) => setTimeout(r, wait));
    wait *= 2;
  }
  throw new Error("gfetch: inalcanzable");
}

interface TabInfo {
  sheetId: number;
  title: string;
  index: number;
  rowCount: number;
  colCount: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const spreadsheetId = Deno.env.get("VISOLUME_SPREADSHEET_ID") ??
      DEFAULT_SPREADSHEET_ID;
    const clientEmail = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_EMAIL");
    let privateKey = Deno.env.get("GOOGLE_PRIVATE_KEY");

    if (!clientEmail || !privateKey) {
      throw new Error("Faltan las credenciales de Google en los Secrets.");
    }
    privateKey = privateKey.replace(/\\n/g, "\n");

    // ── Quién llama: el cron (clave secreta del proyecto) o una admin ─────
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    let allowed = token !== "" && token === serviceKey;
    if (!allowed) {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: isAdmin } = await userClient.rpc("is_admin");
      allowed = isAdmin === true;
    }
    if (!allowed) return json({ error: "No autorizado" }, 403);

    // ── Mes a crear ───────────────────────────────────────────────────────
    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      body = {}; // el cron manda cuerpo vacío
    }
    const dryRun = body.dryRun === true;
    const now = todayInBrussels();

    let ty: number;
    let tm: number;
    if (body.year != null || body.month != null) {
      ty = Number(body.year);
      tm = Number(body.month);
      if (
        !Number.isInteger(ty) || !Number.isInteger(tm) || tm < 1 || tm > 12 ||
        ty < 2026 || ty > 2100
      ) {
        return json({ error: "'year' y 'month' no son válidos." }, 400);
      }
    } else {
      // Sin parámetros: el mes siguiente. Diciembre pasa a enero del año nuevo.
      ty = now.y;
      tm = now.m + 1;
      if (tm > 12) {
        tm = 1;
        ty += 1;
      }
    }

    const targetKey = keyOf(ty, tm);
    if (targetKey < FIRST_OFFICIAL_KEY) {
      return json({
        error:
          "Ese mes es anterior a la primera pestaña oficial (Octubre 2026).",
      }, 400);
    }
    const title = tabTitle(ty, tm);

    // ── Google Sheets ─────────────────────────────────────────────────────
    const auth = new JWT({
      email: clientEmail,
      key: privateKey,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    const { access_token: accessToken } = await auth.authorize();
    const authH = { Authorization: `Bearer ${accessToken}` };
    const jsonH = { ...authH, "Content-Type": "application/json" };
    const base =
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;

    const metaRes = await gfetch(
      `${base}?fields=sheets.properties(sheetId,title,index,gridProperties(rowCount,columnCount))`,
      { headers: authH },
    );
    if (!metaRes.ok) {
      throw new Error(`Error leyendo pestañas: ${await metaRes.text()}`);
    }
    const allTabs: TabInfo[] = ((await metaRes.json()).sheets ?? []).map((
      s: any,
    ) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      index: s.properties.index,
      rowCount: s.properties.gridProperties?.rowCount ?? 1000,
      colCount: s.properties.gridProperties?.columnCount ?? 26,
    }));

    const agenda = allTabs
      .map((t) => ({ ...t, parsed: parseOfficialTab(t.title) }))
      .filter((t) => t.parsed !== null)
      .map((t) => ({ ...t, key: keyOf(t.parsed!.y, t.parsed!.m) }));

    // Idempotencia: el mes ya existe.
    const already = agenda.find((t) => t.key === targetKey);
    if (already) {
      return json({
        success: true,
        alreadyExists: true,
        tab: already.title,
        year: ty,
        month: tm,
      });
    }
    // Por si existiera una pestaña con ese nombre que no es oficial.
    if (allTabs.some((t) => t.title === title)) {
      return json({
        error: `Ya existe una pestaña llamada '${title}'.`,
      }, 409);
    }
    if (!agenda.length) {
      throw new Error("No hay ninguna pestaña oficial de la que partir.");
    }

    // Origen: la pestaña oficial más cercana ANTERIOR al mes pedido (si no
    // hay, la más cercana posterior).
    const before = agenda.filter((t) => t.key < targetKey)
      .sort((a, b) => b.key - a.key);
    const after = agenda.filter((t) => t.key > targetKey)
      .sort((a, b) => a.key - b.key);
    const source = before[0] ?? after[0];

    // Colocación: de más nueva a más antigua (como están ahora).
    const byIndex = [...agenda].sort((a, b) => a.index - b.index);
    const firstOlder = byIndex.find((t) => t.key < targetKey);
    const insertIndex = firstOlder
      ? firstOlder.index
      : byIndex[byIndex.length - 1].index + 1;

    const hasGuideList = allTabs.some((t) => t.title === GUIDE_LIST_TAB);

    if (dryRun) {
      return json({
        success: true,
        dryRun: true,
        wouldCreate: title,
        duplicatedFrom: source.title,
        insertIndex,
        guideDropdowns: hasGuideList,
        year: ty,
        month: tm,
      });
    }

    // ── 1) Duplicar ───────────────────────────────────────────────────────
    const dupRes = await gfetch(`${base}:batchUpdate`, {
      method: "POST",
      headers: jsonH,
      body: JSON.stringify({
        requests: [{
          duplicateSheet: {
            sourceSheetId: source.sheetId,
            insertSheetIndex: insertIndex,
            newSheetName: title,
          },
        }],
      }),
    });
    if (!dupRes.ok) {
      const txt = await dupRes.text();
      // Otra llamada se nos adelantó creándola: no es un error.
      if (/already exists|ya existe/i.test(txt)) {
        return json({
          success: true,
          alreadyExists: true,
          tab: title,
          year: ty,
          month: tm,
        });
      }
      throw new Error(`Error duplicando pestaña: ${txt}`);
    }
    const newProps = (await dupRes.json()).replies[0].duplicateSheet.properties;
    const newSheetId: number = newProps.sheetId;
    const rowCount: number = newProps.gridProperties?.rowCount ??
      source.rowCount;
    const colCount: number = newProps.gridProperties?.columnCount ??
      source.colCount;

    // Si algo falla a partir de aquí, se borra la pestaña a medias: así la
    // próxima llamada no la daría por buena con datos del mes anterior.
    try {
      // ── 2) Cabeceras de la copia ────────────────────────────────────────
      const headRes = await gfetch(
        `${base}/values/${
          encodeURIComponent(`${quoteTab(title)}!1:1`)
        }?valueRenderOption=UNFORMATTED_VALUE`,
        { headers: authH },
      );
      if (!headRes.ok) {
        throw new Error(`Error leyendo la copia: ${await headRes.text()}`);
      }
      const header: unknown[] = ((await headRes.json()).values ?? [])[0] ?? [];

      // ── 3) Vaciar datos: fila 2 hacia abajo, TODAS las columnas ─────────
      // Incluye las "fórmulas" (=185*2...): en Visolume son importes por fila.
      // Solo valores: formato, casillas y desplegables se conservan.
      const clearRes = await gfetch(`${base}/values:batchClear`, {
        method: "POST",
        headers: jsonH,
        body: JSON.stringify({
          ranges: [`${quoteTab(title)}!2:${rowCount}`],
        }),
      });
      if (!clearRes.ok) {
        throw new Error(`Error vaciando datos: ${await clearRes.text()}`);
      }

      // ── 4) Formato: combinaciones y tachado del mes anterior ────────────
      // Las combinaciones (Club de los 60) y los tachados eran de tours
      // concretos del mes pasado; en filas vacías solo estorban.
      const requests: unknown[] = [
        { unmergeCells: { range: { sheetId: newSheetId, startRowIndex: 1 } } },
        {
          repeatCell: {
            range: { sheetId: newSheetId, startRowIndex: 1 },
            cell: {
              userEnteredFormat: { textFormat: { strikethrough: false } },
            },
            fields: "userEnteredFormat.textFormat.strikethrough",
          },
        },
      ];

      // ── 5) Desplegables de guías: lista completa, ningún nombre marcado ─
      // Misma regla que aplica el Apps Script (lista de 'Guías BD', no
      // estricta). Sustituye las listas fijas que arrastra la copia.
      const guideCols = header
        .map((h, i) => (GUIDE_KEYS.has(hkey(h)) ? i : -1))
        .filter((i) => i !== -1);
      if (hasGuideList) {
        for (const c of guideCols) {
          requests.push({
            setDataValidation: {
              range: {
                sheetId: newSheetId,
                startRowIndex: 1,
                endRowIndex: rowCount,
                startColumnIndex: c,
                endColumnIndex: c + 1,
              },
              rule: {
                condition: {
                  type: "ONE_OF_RANGE",
                  values: [{
                    userEnteredValue:
                      `='${GUIDE_LIST_TAB}'!$A$2:$A$${GUIDE_LIST_MAX_ROWS}`,
                  }],
                },
                showCustomUi: true,
                strict: false, // se aceptan notas como "(Graça)"
              },
            },
          });
        }
      }

      const fmtRes = await gfetch(`${base}:batchUpdate`, {
        method: "POST",
        headers: jsonH,
        body: JSON.stringify({ requests }),
      });
      if (!fmtRes.ok) {
        throw new Error(`Error preparando la pestaña: ${await fmtRes.text()}`);
      }

      // ── 6) Retoques no fatales ──────────────────────────────────────────
      // · Casilla de la columna A (cabecera vacía o "..") en todas las filas.
      // · Restos de enlaces de fotos (Foto Grupo / Voucher) por si el vaciado
      //   de valores los dejara en el formato de texto enriquecido.
      const warnings: string[] = [];
      try {
        const extra: unknown[] = [{
          repeatCell: {
            range: { sheetId: newSheetId, startRowIndex: 1 },
            cell: {},
            fields: "textFormatRuns,hyperlink",
          },
        }];
        if (hkey(header[0]) === "") {
          extra.push({
            setDataValidation: {
              range: {
                sheetId: newSheetId,
                startRowIndex: 1,
                endRowIndex: rowCount,
                startColumnIndex: 0,
                endColumnIndex: 1,
              },
              rule: { condition: { type: "BOOLEAN" }, strict: true },
            },
          });
        }
        const r = await gfetch(`${base}:batchUpdate`, {
          method: "POST",
          headers: jsonH,
          body: JSON.stringify({ requests: extra }),
        });
        if (!r.ok) warnings.push(await r.text());
      } catch (e) {
        warnings.push(e instanceof Error ? e.message : String(e));
      }

      return json({
        success: true,
        created: true,
        tab: title,
        year: ty,
        month: tm,
        duplicatedFrom: source.title,
        columns: colCount,
        guideDropdowns: hasGuideList
          ? guideCols.length
          : `omitidos: no existe la pestaña '${GUIDE_LIST_TAB}'`,
        warnings,
      });
    } catch (inner) {
      try {
        await gfetch(`${base}:batchUpdate`, {
          method: "POST",
          headers: jsonH,
          body: JSON.stringify({
            requests: [{ deleteSheet: { sheetId: newSheetId } }],
          }),
        });
      } catch (rollbackErr) {
        console.error("no pude borrar la pestaña a medias:", rollbackErr);
      }
      throw inner;
    }
  } catch (error) {
    console.error("create-monthly-agenda-visolume error:", error);
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
