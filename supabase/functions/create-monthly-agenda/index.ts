import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { JWT } from "npm:google-auth-library@9.1.0";
import { createClient } from "npm:@supabase/supabase-js@2";

// ═══════════════════════════════════════════════════════════════════════════
// create-monthly-agenda
//
// Crea la pestaña "Agenda <Mes>" de un mes duplicando la anterior (mismas
// columnas, estilos, formato condicional, columnas ocultas, congelado...),
// vacía los datos y deja los desplegables de guías sin ningún nombre marcado.
//
// Llamadas:
//  · Cron (día 15)  → sin cuerpo: crea el mes SIGUIENTE (hora de Bruselas).
//  · App (admin)    → { "year": 2027, "month": 1 } crea justo ese mes.
//  · { ..., "dryRun": true } solo informa de lo que haría.
//
// Nombres de pestaña:
//  · Hasta octubre de 2026 (incluido): "Agenda Octubre" (sin año, como están).
//  · Desde noviembre de 2026: "Agenda Noviembre 2026", "Agenda Enero 2027"...
//  Si cambias esta regla, cambia también tabNameForDate en sync-google-sheets.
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

// Pestañas sin año: se consideran de este año, y llegan hasta LEGACY_LAST_KEY.
const LEGACY_YEAR = 2026;
const LEGACY_LAST_KEY = 202610;

// Pestaña oculta que mantiene el Apps Script con la lista de guías.
const GUIDE_LIST_TAB = "Lista Guías";
const GUIDE_LIST_MAX_ROWS = 500;

const keyOf = (y: number, m: number) => y * 100 + m;

function tabTitle(y: number, m: number): string {
  const base = `Agenda ${MESES[m - 1]}`;
  return keyOf(y, m) <= LEGACY_LAST_KEY ? base : `${base} ${y}`;
}

const stripAccents = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// "Agenda Octubre" -> {2026, 10} · "Agenda Enero 2027" -> {2027, 1}
function parseTabTitle(title: string): { y: number; m: number } | null {
  const mt = title.trim().match(/^Agenda\s+(\S+)(?:\s+(\d{4}))?$/i);
  if (!mt) return null;
  const idx = MESES.findIndex((n) => stripAccents(n) === stripAccents(mt[1]));
  if (idx === -1) return null;
  return { y: mt[2] ? parseInt(mt[2], 10) : LEGACY_YEAR, m: idx + 1 };
}

function todayInBrussels(): { y: number; m: number } {
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" })
    .format(new Date()); // YYYY-MM-DD
  return { y: +iso.slice(0, 4), m: +iso.slice(5, 7) };
}

function colLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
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
    const spreadsheetId = Deno.env.get("SYNC_SPREADSHEET_ID");
    const clientEmail = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_EMAIL");
    let privateKey = Deno.env.get("GOOGLE_PRIVATE_KEY");

    if (!spreadsheetId) throw new Error("Falta el secret SYNC_SPREADSHEET_ID.");
    if (!clientEmail || !privateKey) {
      throw new Error("Faltan las credenciales de Google en los Secrets.");
    }
    privateKey = privateKey.replace(/\\n/g, "\n");

    // ── Quién llama: el cron (clave service_role) o una admin con sesión ──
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
      .map((t) => ({ ...t, parsed: parseTabTitle(t.title) }))
      .filter((t) => t.parsed !== null)
      .map((t) => ({ ...t, key: keyOf(t.parsed!.y, t.parsed!.m) }));

    // Idempotencia: el mes ya existe (con año o sin él, da igual cómo se llame).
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
    if (!agenda.length) {
      throw new Error(
        "No hay ninguna pestaña 'Agenda <Mes>' de la que partir.",
      );
    }

    // Origen: la pestaña más cercana ANTERIOR al mes pedido (si no hay,
    // la más cercana posterior).
    const before = agenda.filter((t) => t.key < targetKey)
      .sort((a, b) => b.key - a.key);
    const after = agenda.filter((t) => t.key > targetKey)
      .sort((a, b) => a.key - b.key);
    const source = before[0] ?? after[0];

    // Colocación: de más nueva a más antigua, como están ahora.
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
      // ── 2) Leer fórmulas y cabeceras de la copia ────────────────────────
      const readRes = await gfetch(
        `${base}/values/${
          encodeURIComponent(`'${title}'`)
        }?valueRenderOption=FORMULA`,
        { headers: authH },
      );
      if (!readRes.ok) {
        throw new Error(`Error leyendo la copia: ${await readRes.text()}`);
      }
      const rows: unknown[][] = (await readRes.json()).values ?? [];
      const header = rows[0] ?? [];
      const width = Math.max(colCount, header.length);

      // Una columna con fórmulas (p. ej. una comisión calculada) se deja
      // intacta; el resto se vacía.
      const isFormulaCol: boolean[] = new Array(width).fill(false);
      for (let i = 1; i < rows.length; i++) {
        (rows[i] ?? []).forEach((v, c) => {
          if (typeof v === "string" && v.startsWith("=")) {
            isFormulaCol[c] = true;
          }
        });
      }

      // ── 3) Vaciar datos: fila 2 hacia abajo, TODAS las columnas ─────────
      // (solo valores: formato, casillas y desplegables se conservan)
      const ranges: string[] = [];
      let start = -1;
      for (let c = 0; c <= width; c++) {
        const clear = c < width && !isFormulaCol[c];
        if (clear && start === -1) start = c;
        if (!clear && start !== -1) {
          ranges.push(
            `'${title}'!${colLetter(start)}2:${colLetter(c - 1)}${rowCount}`,
          );
          start = -1;
        }
      }
      if (ranges.length) {
        const clearRes = await gfetch(`${base}/values:batchClear`, {
          method: "POST",
          headers: jsonH,
          body: JSON.stringify({ ranges }),
        });
        if (!clearRes.ok) {
          throw new Error(`Error vaciando datos: ${await clearRes.text()}`);
        }
      }

      // ── 4) Formato: celdas combinadas y tachado del mes anterior ────────
      // Las combinaciones y los tachados eran de tours concretos del mes
      // pasado; en filas vacías solo estorban. La cabecera no se toca.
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
      // Misma regla que aplica el Apps Script (lista de 'Lista Guías', no
      // estricta). Sustituye las listas por fila que arrastra la copia.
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
                strict: false,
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

      

      return json({
        success: true,
        created: true,
        tab: title,
        year: ty,
        month: tm,
        duplicatedFrom: source.title,
        clearedRanges: ranges.length,
        formulaColumnsKept: isFormulaCol
          .map((f, i) => (f ? colLetter(i) : null))
          .filter(Boolean),
        guideDropdowns: hasGuideList
          ? guideCols.map((c) => colLetter(c))
          : "omitidos: no existe la pestaña 'Lista Guías'",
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
    console.error("create-monthly-agenda error:", error);
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});