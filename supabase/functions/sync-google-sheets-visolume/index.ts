// ═══════════════════════════════════════════════════════════════════════════
// sync-google-sheets-visolume
// Sincronización BD ⇄ Sheet SOLO para el proveedor Visolume.
// Separada a propósito de sync-google-sheets (Bespoke): sin ningún `if` de
// proveedor mezclado. Comparte únicamente utilidades puras en _shared/.
//
// Secrets (además de GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY):
//   VISOLUME_SPREADSHEET_ID  id del Sheet (si falta, se usa el de abajo)
//   VISOLUME_CREATE_ROWS     "true" para que append_tours escriba filas
//   VISOLUME_SYNC_SECRET     (opcional) si existe, toda petición debe traer
//                            la cabecera  x-sync-secret  con ese valor
//   VISOLUME_STATUS_MARKS    "true" activa: casilla (A) = Finalizado y
//                            tachado = Cancelado (en ambos sentidos).
//                            OJO: es un secret PROPIO de Visolume; no es el
//                            SHEET_STATUS_MARKS de Bespoke.
//
// Acciones: import_tours · append_tours · sync_guide_list ·
//           get_assignable_guides · create_monthly_agenda · sync_status_marks
// Webhooks BD: tabla `tours` (UPDATE → push al Sheet) y `guides`.
// ═══════════════════════════════════════════════════════════════════════════
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { JWT } from "npm:google-auth-library@9.1.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  type Cell,
  chunkArray,
  clean,
  colLetter,
  type ColumnMap,
  corsHeaders,
  dateSerial,
  type Db,
  fetchAllPaged,
  gfetch,
  isBlankCell,
  json,
  mapColumns,
  norm,
  normPeriod,
  parseDateTime,
  type ParsedRecord,
  parseRangeStart,
  resolveOrCreateByName,
  todayInBrussels,
} from "../_shared/sheet-core.ts";
import {
  getVisolumeProviderId,
  isOwnProviderName,
} from "../_shared/visolume-provider.ts";
import {
  applyMergeFill,
  headerRowIndex,
  isClub60,
  type MergeRange,
  parseAgendaVisolume,
} from "./parser.ts";

// ─── RESOLUCIÓN DE NOMBRES DE GUÍA (alias + coincidencia segura) ───────────
// Misma lógica que sync-google-sheets (Bespoke): exacto → alias → tokens.
const gkey = (s: unknown): string =>
  norm(String(s ?? "")).replace(/[.()\[\],;:]/g, " ").replace(/\s+/g, " ")
    .trim();

// clave normalizada del texto del Sheet → nombre EXACTO del guía en la BD
const GUIDE_ALIASES: Record<string, string> = {
  "mariajo de rojas": "María José",
  "maria jo de rojas": "María José",
  "mariajo": "María José",
  "francini urena": "Francini",
  "mauricio real": "Mauricio del Real",
  "blanca": "Blanca García",
  "arturo h": "Arturo",
  "juanan": "Juan Antonio Durán",
  "sabrina rizello": "Sabrina Rizzello",
  "paulina rosas": "Paulina Rosa",
  "paulina de rosas": "Paulina Rosa",
  "sofia diaz": "Sofia Mariana",
  "sofia dias": "Sofia Mariana",
};

function matchGuide(
  raw: string,
  guides: { id: string; name: string }[],
): string | null {
  const k = gkey(raw);
  if (!k) return null;
  const exact = guides.find((g) => gkey(g.name) === k);
  if (exact) return exact.id;
  const alias = GUIDE_ALIASES[k];
  if (alias) {
    const a = guides.find((g) => gkey(g.name) === gkey(alias));
    if (a) return a.id;
  }
  // Tokens: cada token del Sheet debe casar con un token distinto del guía
  // (igual, o inicial de una letra: "Beatriz M." ↔ "Beatriz Martinez").
  const st = k.split(" ");
  const cands: { id: string; exactTokens: number }[] = [];
  for (const g of guides) {
    const gt = gkey(g.name).split(" ");
    const used = new Set<number>();
    let exactTokens = 0;
    let ok = true;
    for (const t of st) {
      let hit = gt.findIndex((x, i) => !used.has(i) && x === t);
      if (hit !== -1) exactTokens++;
      else if (t.length === 1) {
        hit = gt.findIndex((x, i) => !used.has(i) && x.startsWith(t));
      }
      if (hit === -1) { ok = false; break; }
      used.add(hit);
    }
    if (ok) cands.push({ id: g.id, exactTokens });
  }
  if (cands.length === 1) return cands[0].id;
  if (cands.length > 1) {
    const best = Math.max(...cands.map((c) => c.exactTokens));
    const top = cands.filter((c) => c.exactTokens === best);
    if (top.length === 1) return top[0].id;
  }
  return null; // ambiguo o desconocido → NO se adivina
}

// ─── CONFIGURACIÓN ──────────────────────────────────────────────────────────
const DEFAULT_SPREADSHEET_ID = "1dZrkTJ0dKZ0ROy94jx_W7Ie8xiuCWAhtm-bwYwH-NGw";
// Margen del push BD → Sheet (ver comentario en sync-google-sheets).
const CONFLICT_TOLERANCE_MS = 5000;

// Tienen que coincidir con el Apps Script.
const GUIDE_LIST_TAB = "Guías BD";
const GUIDE_LIST_MAX_ROWS = 500;

// Igual que en el adapter de la webapp.
const BACKUPS_COUNT_AS_BUSY = true;

// ★ Estados ↔ marcas del Sheet (valores EXACTOS de la BD / webapp):
//  · casilla de la columna A marcada <-> Finalizado
//  · fila tachada                    <-> Cancelado
const COMPLETED_STATUS = "Finalizado";
const CANCELLED_STATUS = "Cancelado";

// Columnas que Club de los 60 combina entre sus filas #1 y #2 (0-based:
// F, M y P). Se usan al CREAR filas nuevas.
const C60_MERGE_COLS = [5, 12, 15];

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
// Primera pestaña oficial. Lo anterior usa el formato antiguo y no se toca.
const FIRST_OFFICIAL = { year: 2026, month: 10 };

function tabNameForDate(dateISO: string): string | null {
  const y = parseInt(dateISO.slice(0, 4), 10);
  const m = parseInt(dateISO.slice(5, 7), 10);
  if (!y || !m) return null;
  if (
    y < FIRST_OFFICIAL.year ||
    (y === FIRST_OFFICIAL.year && m < FIRST_OFFICIAL.month)
  ) {
    return null;
  }
  return `${MESES[m - 1]} ${y}`;
}

function isOfficialTab(name: string): boolean {
  const m = /^(\S+) (\d{4})$/.exec(name.trim());
  if (!m) return false;
  const mi = MESES.indexOf(m[1]);
  if (mi === -1) return false;
  const y = +m[2];
  return y > FIRST_OFFICIAL.year ||
    (y === FIRST_OFFICIAL.year && mi + 1 >= FIRST_OFFICIAL.month);
}

const quoteTab = (tab: string) => `'${tab.replace(/'/g, "''")}'`;
const unquoteTab = (s: string) => s.replace(/^'|'$/g, "").replace(/''/g, "'");
const sheetsBase = (id: string) =>
  `https://sheets.googleapis.com/v4/spreadsheets/${id}`;
const VALUES_PARAMS =
  "valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER";

// ─── PROVEEDOR ──────────────────────────────────────────────────────────────
const getProviderId = (supabase: Db) =>
  getVisolumeProviderId(supabase) as Promise<string>;

// ─── ★ ESTADOS: CASILLA (A) = FINALIZADO · TACHADO = CANCELADO ──────────────
const marksEnabled = () => Deno.env.get("VISOLUME_STATUS_MARKS") === "true";

// La casilla es la columna A, y solo si el ID no está en la A.
const doneColOf = (idCol: number) => (idCol > 0 ? 0 : -1);

// Casilla de Sheets (true/false) o "SI"/"X".
const isChecked = (v: unknown): boolean => {
  if (typeof v === "boolean") return v;
  return ["si", "s", "x", "true", "1", "yes"].includes(norm(v));
};

// Estado final de una fila combinando texto de "Estado", casilla y tachado.
// Prioridad: tachado > casilla > texto.
//  · Tachar / marcar          -> Cancelado / Finalizado.
//  · Destachar / desmarcar    -> deja de serlo (solo si la BD lo tenía así y el
//    texto de Estado sigue siendo el viejo).
//  · Escribir "Cancelado" / "Finalizado" a mano en Estado se respeta; el
//    push-back de la BD luego tacha / marca la fila para que cuadre.
function resolveStatus(
  text: string,
  struck: boolean,
  done: boolean,
  existingStatus: string | null | undefined,
): string {
  if (struck) return CANCELLED_STATUS;
  if (done) return COMPLETED_STATUS;
  const t = norm(text);
  const was = norm(existingStatus);
  if (t === norm(CANCELLED_STATUS) && was === norm(CANCELLED_STATUS)) {
    return "Confirmado";
  }
  if (t === norm(COMPLETED_STATUS) && was === norm(COMPLETED_STATUS)) {
    return "Confirmado";
  }
  return text;
}

// Igual que la webapp: finalizado = estado Finalizado o completed_at;
// cancelado gana siempre.
const isCancelledRow = (t: Record<string, any>) =>
  t.status === CANCELLED_STATUS;
const isDoneRow = (t: Record<string, any>) =>
  !isCancelledRow(t) &&
  (t.status === COMPLETED_STATUS || t.completed_at != null);

// Filas tachadas (formato nativo). La API de values NO devuelve formato: hay que
// usar spreadsheets.get con includeGridData. Se mira la celda del ID y la de la
// Fecha de cada fila. Devuelve filas 1-based (la pestaña se lee desde A1).
async function fetchStruckRows(
  base: string,
  authHeader: Record<string, string>,
  tab: string,
  columns: number[],
  rowCount: number,
): Promise<Set<number>> {
  const params = new URLSearchParams({
    includeGridData: "true",
    fields:
      "sheets.data(startRow,rowData.values.userEnteredFormat.textFormat.strikethrough)",
  });
  for (const col of columns) {
    if (col === -1) continue;
    const L = colLetter(col);
    params.append("ranges", `${quoteTab(tab)}!${L}1:${L}${rowCount}`);
  }
  const res = await gfetch(`${base}?${params}`, { headers: authHeader });
  if (!res.ok) throw new Error(`Error leyendo formato: ${await res.text()}`);

  const struck = new Set<number>();
  for (const block of (await res.json()).sheets?.[0]?.data ?? []) {
    const first = block.startRow ?? 0;
    (block.rowData ?? []).forEach((rd: any, i: number) => {
      if (rd?.values?.[0]?.userEnteredFormat?.textFormat?.strikethrough) {
        struck.add(first + i + 1);
      }
    });
  }
  return struck;
}

// Tachar / destachar una fila desde startCol hasta el final, SALTANDO las
// columnas indicadas. ★ Club de los 60: sus filas #1 y #2 comparten celdas
// combinadas; tachar una celda combinada tacharía el texto de AMBOS tours, así
// que esas columnas nunca se tocan (solo se tacha lo propio de cada fila).
function strikeRequests(
  sheetId: number,
  row: number, // 1-based
  on: boolean,
  startCol: number,
  excludeCols: number[] = [],
) {
  const seg = (a: number, b?: number) => ({
    repeatCell: {
      range: {
        sheetId,
        startRowIndex: row - 1,
        endRowIndex: row,
        startColumnIndex: a,
        ...(b !== undefined ? { endColumnIndex: b } : {}),
      },
      cell: { userEnteredFormat: { textFormat: { strikethrough: on } } },
      fields: "userEnteredFormat.textFormat.strikethrough",
    },
  });
  const out: unknown[] = [];
  let from = startCol;
  for (const ex of [...excludeCols].sort((x, y) => x - y)) {
    if (ex < from) continue;
    if (ex > from) out.push(seg(from, ex));
    from = ex + 1;
  }
  out.push(seg(from));
  return out;
}

// Columnas de esa fila (0-based) que forman parte de una combinación vertical
// (varias filas): las de Club de los 60.
function mergedColsForRow(merges: MergeRange[], row0: number): number[] {
  const s = new Set<number>();
  for (const m of merges) {
    if (
      row0 >= m.startRowIndex && row0 < m.endRowIndex &&
      m.endRowIndex - m.startRowIndex > 1
    ) {
      for (let c = m.startColumnIndex; c < m.endColumnIndex; c++) s.add(c);
    }
  }
  return [...s].sort((a, b) => a - b);
}

// ─── ★ FOTOS: ENLACES POR GUÍA EN "Foto Grupo" Y "Voucher" ──────────────────
// Interruptor propio de Visolume (no es el SHEET_PHOTO_LINKS de Bespoke).
const photoLinksEnabled = () => Deno.env.get("VISOLUME_PHOTO_LINKS") === "true";

// jsonb { "<guide_id>": ["url"] } -> mapa limpio (solo URLs https).
function photoMap(raw: unknown): Record<string, string[]> {
  let v: unknown = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return {};
    }
  }
  const out: Record<string, string[]> = {};
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const [id, urls] of Object.entries(v as Record<string, unknown>)) {
      if (!Array.isArray(urls)) continue;
      const ok = urls.filter(
        (u): u is string => typeof u === "string" && /^https:\/\//.test(u),
      );
      if (ok.length) out[id] = ok;
    }
  }
  return out;
}

// "Ana · Pedro · Lucía", y cada nombre es un hiperenlace a su foto.
// Si un guía tuviera más de una foto: "Ana 1 · Ana 2".
function buildLinkedCell(
  entries: { name: string; urls: string[] }[],
): { text: string; runs: unknown[] } | null {
  let text = "";
  const runs: unknown[] = [];
  for (const { name, urls } of entries) {
    urls.forEach((url, i) => {
      if (text !== "") {
        runs.push({ startIndex: text.length, format: {} }); // separador sin enlace
        text += " · ";
      }
      runs.push({
        startIndex: text.length,
        format: {
          link: { uri: url },
          underline: true,
          foregroundColor: { red: 0.07, green: 0.33, blue: 0.8 },
        },
      });
      text += urls.length > 1 ? `${name} ${i + 1}` : name;
    });
  }
  return text ? { text, runs } : null;
}

const linkedCellRequest = (
  sheetId: number,
  row: number, // 1-based
  col: number,
  cell: { text: string; runs: unknown[] },
) => ({
  updateCells: {
    start: { sheetId, rowIndex: row - 1, columnIndex: col },
    rows: [{
      values: [{
        userEnteredValue: { stringValue: cell.text },
        textFormatRuns: cell.runs,
      }],
    }],
    fields: "userEnteredValue,textFormatRuns",
  },
});

// ─── LECTURA DE UNA PESTAÑA (valores + celdas combinadas) ───────────────────
class TabMissingError extends Error {}

async function isAuthorized(req: Request): Promise<boolean> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const secret = Deno.env.get("VISOLUME_SYNC_SECRET");
  const authHeader = req.headers.get("Authorization") ?? "";

  // 1) Llamadas internas (otras edge functions, cron...)
  if (authHeader === `Bearer ${serviceKey}`) return true;
  if (secret && req.headers.get("x-sync-secret") === secret) return true;

  // 2) La coordinadora desde la webapp
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data, error } = await userClient.rpc("is_admin");
  return !error && data === true;
}

async function fetchTabMerges(
  base: string,
  authHeader: Record<string, string>,
  tab: string,
): Promise<MergeRange[]> {
  try {
    const url = `${base}?ranges=${encodeURIComponent(quoteTab(tab))}&fields=${
      encodeURIComponent("sheets(properties.title,merges)")
    }`;
    const r = await gfetch(url, { headers: authHeader });
    if (!r.ok) return [];
    const sheets = ((await r.json()).sheets ?? []) as {
      properties?: { title?: string };
      merges?: MergeRange[];
    }[];
    const s = sheets.find((x) => x.properties?.title === tab) ?? sheets[0];
    return s?.merges ?? [];
  } catch (e) {
    console.warn(`merges de '${tab}':`, e);
    return [];
  }
}

async function readTab(
  base: string,
  authHeader: Record<string, string>,
  tab: string,
): Promise<{ rows: Cell[][]; merges: MergeRange[] }> {
  const [res, merges] = await Promise.all([
    gfetch(
      `${base}/values/${encodeURIComponent(quoteTab(tab))}?${VALUES_PARAMS}`,
      { headers: authHeader },
    ),
    fetchTabMerges(base, authHeader, tab),
  ]);
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 400 && /unable to parse range/i.test(t)) {
      throw new TabMissingError(`no existe la pestaña ${tab}`);
    }
    throw new Error(`Error leyendo '${tab}' (${res.status}): ${t}`);
  }
  const rows: Cell[][] = (await res.json()).values || [];
  let typeCol = -1;
  try {
    typeCol = mapColumns(rows[headerRowIndex(rows)] || []).c.type;
  } catch {
    // sin cabeceras: no hay nada que rellenar
  }
  applyMergeFill(rows, merges, typeCol);
  return { rows, merges };
}

// ¿(fila, columna) es una celda "oculta" de una combinación? (no es la ancla)
const hiddenMerged = (
  merges: MergeRange[],
  row0: number,
  col0: number,
): boolean =>
  merges.some((m) =>
    row0 >= m.startRowIndex && row0 < m.endRowIndex &&
    col0 >= m.startColumnIndex && col0 < m.endColumnIndex &&
    !(row0 === m.startRowIndex && col0 === m.startColumnIndex)
  );

// Caché del sheetId de cada pestaña
const SHEET_ID_CACHE = new Map<string, number>();

async function getSheetId(
  base: string,
  authHeader: Record<string, string>,
  spreadsheetId: string,
  tab: string,
): Promise<number> {
  const key = `${spreadsheetId}|${tab}`;
  const hit = SHEET_ID_CACHE.get(key);
  if (hit !== undefined) return hit;
  const r = await gfetch(`${base}?fields=sheets.properties(sheetId,title)`, {
    headers: authHeader,
  });
  if (!r.ok) throw new Error(`Error leyendo pestañas: ${await r.text()}`);
  const found = ((await r.json()).sheets ?? []).find(
    (s: { properties: { title: string } }) => s.properties.title === tab,
  );
  if (!found) throw new Error(`No encontré la pestaña ${tab}`);
  SHEET_ID_CACHE.set(key, found.properties.sheetId as number);
  return found.properties.sheetId as number;
}

// ─── LISTA DE GUÍAS PARA LOS DESPLEGABLES ───────────────────────────────────
async function syncGuideList(
  supabase: Db,
  accessToken: string,
  spreadsheetId: string,
): Promise<{ count: number; tab: string; created: boolean }> {
  const { data, error } = await supabase.from("guides").select("name");
  if (error) throw new Error(`No pude leer 'guides': ${error.message}`);

  const seen = new Set<string>();
  const names: string[] = [];
  for (const g of (data ?? []) as { name: string | null }[]) {
    const n = clean(g.name);
    if (!n) continue;
    const key = norm(n);
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(n);
  }
  names.sort((a, b) => a.localeCompare(b, "es"));

  if (names.length > GUIDE_LIST_MAX_ROWS - 1) {
    throw new Error(
      `Hay ${names.length} guías y la lista solo admite ${
        GUIDE_LIST_MAX_ROWS - 1
      }. Sube GUIDE_LIST_MAX_ROWS (aquí y en el Apps Script).`,
    );
  }

  const authHeader = { Authorization: `Bearer ${accessToken}` };
  const base = sheetsBase(spreadsheetId);

  const metaRes = await gfetch(`${base}?fields=sheets.properties.title`, {
    headers: authHeader,
  });
  if (!metaRes.ok) {
    throw new Error(`Error leyendo pestañas: ${await metaRes.text()}`);
  }
  const titles: string[] = ((await metaRes.json()).sheets || []).map((
    s: { properties: { title: string } },
  ) => s.properties.title);

  let created = false;
  if (!titles.includes(GUIDE_LIST_TAB)) {
    const addRes = await gfetch(`${base}:batchUpdate`, {
      method: "POST",
      headers: { ...authHeader, "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: GUIDE_LIST_TAB } } }],
      }),
    });
    if (!addRes.ok) {
      throw new Error(`Error creando la pestaña: ${await addRes.text()}`);
    }
    created = true;
  }

  const values = [
    ["Guías (se actualiza solo desde la base de datos, no editar)"],
    ...names.map((n) => [n]),
  ];
  const writeRange = encodeURIComponent(
    `'${GUIDE_LIST_TAB}'!A1:A${values.length}`,
  );
  const writeRes = await gfetch(
    `${base}/values/${writeRange}?valueInputOption=RAW`,
    {
      method: "PUT",
      headers: { ...authHeader, "Content-Type": "application/json" },
      body: JSON.stringify({ values }),
    },
  );
  if (!writeRes.ok) {
    throw new Error(`Error escribiendo la lista: ${await writeRes.text()}`);
  }

  if (values.length < GUIDE_LIST_MAX_ROWS) {
    const clearRange = encodeURIComponent(
      `'${GUIDE_LIST_TAB}'!A${values.length + 1}:A${GUIDE_LIST_MAX_ROWS}`,
    );
    const clearRes = await gfetch(`${base}/values/${clearRange}:clear`, {
      method: "POST",
      headers: authHeader,
    });
    if (!clearRes.ok) {
      throw new Error(`Error limpiando el resto: ${await clearRes.text()}`);
    }
  }

  return { count: names.length, tab: GUIDE_LIST_TAB, created };
}

// ─── GUÍAS ASIGNABLES POR FILA (desplegables) ───────────────────────────────
// Misma regla que la webapp, con UNA excepción: en Club de los 60, el Back Up 2
// de la fila hermana (mismo día) no cuenta como ocupado para el slot Back Up 2.
// Por eso cada fila devuelve dos listas: `allowed` y `allowedBackup2`.
async function getAssignableGuidesForSheet(
  supabase: Db,
  accessToken: string,
  spreadsheetId: string,
  tab: string,
  fromDate?: string,
) {
  const from = fromDate ?? todayInBrussels();
  const authHeader = { Authorization: `Bearer ${accessToken}` };
  const { rows: sheetRows } = await readTab(
    sheetsBase(spreadsheetId),
    authHeader,
    tab,
  );
  if (sheetRows.length < 2) return { from, rows: [] };

  const parsed = parseAgendaVisolume(sheetRows, {
    isOwnProvider: isOwnProviderName,
  });
  const targets = parsed.records
    .map((rec, i) => ({ rec, row: parsed.meta[i].row }))
    .filter((t) => t.rec.date >= from);
  if (!targets.length) return { from, rows: [] };

  const dates = targets.map((t) => t.rec.date).sort();
  const minDate = dates[0];
  const maxDate = dates[dates.length - 1];

  const { data: guideRows, error: guideErr } = await supabase
    .from("guides").select("id, name");
  if (guideErr) throw new Error(`No pude leer 'guides': ${guideErr.message}`);
  const nameById = new Map<string, string>();
  for (const g of (guideRows ?? []) as { id: string; name: string }[]) {
    nameById.set(g.id, g.name);
  }

  const availRows = await fetchAllPaged(
    (a, b) =>
      supabase.from("guide_availability")
        .select("guide_id, date, status, shift")
        .gte("date", minDate).lte("date", maxDate)
        .order("date").order("guide_id").order("shift")
        .range(a, b),
    "guide_availability",
  );
  const tourRows = await fetchAllPaged(
    (a, b) =>
      supabase.from("tours")
        .select(
          "service_id, date, period, status, tour_type, guide_lead_id, backup_1_id, backup_2_id, backup_3_id",
        )
        .gte("date", minDate).lte("date", maxDate)
        .order("service_id")
        .range(a, b),
    "tours",
  );

  const availByDate = new Map<string, any[]>();
  for (const a of availRows) {
    const list = availByDate.get(a.date) ?? [];
    list.push(a);
    availByDate.set(a.date, list);
  }
  const toursByDate = new Map<string, any[]>();
  const tourByServiceId = new Map<string, any>();
  for (const t of tourRows) {
    const list = toursByDate.get(t.date) ?? [];
    list.push(t);
    toursByDate.set(t.date, list);
    tourByServiceId.set(t.service_id, t);
  }

  const appliesTo = (shift: string, period: string) =>
    shift === "FULL" || period === "NT" || shift === period;

  const rows = targets.map(({ rec, row }) => {
    const period = normPeriod(
      rec.period ?? tourByServiceId.get(rec.service_id)?.period,
    );
    const recIsC60 = isClub60(rec.tour_type);

    const ok = new Set<string>();
    const blocked = new Set<string>();
    for (const a of availByDate.get(rec.date) ?? []) {
      if (!appliesTo(String(a.shift), period)) continue;
      if (a.status === "blocked") blocked.add(a.guide_id);
      else if (a.status === "available") ok.add(a.guide_id);
    }
    for (const id of blocked) ok.delete(id);

    const busyFor = (forBackup2Slot: boolean) => {
      const busy = new Set<string>();
      for (const t of toursByDate.get(rec.date) ?? []) {
        if (t.service_id === rec.service_id) continue;
        if (t.status === "Cancelado") continue;
        if (normPeriod(t.period) !== period) continue;
        const sibling = forBackup2Slot && recIsC60 && isClub60(t.tour_type);
        const ids = [t.guide_lead_id];
        if (BACKUPS_COUNT_AS_BUSY) {
          ids.push(t.backup_1_id, t.backup_3_id);
          if (!sibling) ids.push(t.backup_2_id);
        }
        for (const id of ids) if (id) busy.add(id);
      }
      return busy;
    };
    const namesFor = (busy: Set<string>) =>
      [...ok]
        .filter((id) => !busy.has(id))
        .map((id) => nameById.get(id))
        .filter((n): n is string => !!n)
        .sort((x, y) => x.localeCompare(y, "es"));

    return {
      row,
      date: rec.date,
      period,
      allowed: namesFor(busyFor(false)),
      allowedBackup2: namesFor(busyFor(true)),
    };
  });

  return { from, rows };
}

// ─── AÑADIR AL SHEET LOS TOURS QUE AÚN NO TIENEN FILA ───────────────────────
// Idempotente. Solo tours de Visolume. Por pestaña: lectura + re-lectura del ID
// + escritura + formato. Las filas nuevas se añaden al final (el botón Ordenar
// del Sheet las coloca por fecha).
async function appendToursToSheet(
  supabase: Db,
  accessToken: string,
  spreadsheetId: string,
  serviceIds: string[],
) {
  const authHeader = { Authorization: `Bearer ${accessToken}` };
  const jsonHeaders = { ...authHeader, "Content-Type": "application/json" };
  const base = sheetsBase(spreadsheetId);

  const failed: { serviceId: string; reason: string }[] = [];
  const skippedInactive: string[] = [];
  const tabsOut: {
    tab: string;
    created: number;
    existed: number;
    firstRow?: number;
  }[] = [];
  let created = 0;
  let existed = 0;

  const providerId = await getProviderId(supabase);

  const wanted = [
    ...new Set(serviceIds.map((s) => String(s).trim()).filter(Boolean)),
  ];
  const tours: Record<string, any>[] = [];
  for (const batch of chunkArray(wanted, 100)) {
    const { data, error } = await supabase
      .from("tours").select("*").in("service_id", batch);
    if (error) throw new Error(`No pude leer 'tours': ${error.message}`);
    tours.push(...((data ?? []) as Record<string, any>[]));
  }
  const foundIds = new Set(tours.map((t) => String(t.service_id)));
  for (const id of wanted) {
    if (!foundIds.has(id)) {
      failed.push({ serviceId: id, reason: "no existe en la base de datos" });
    }
  }

  const usable: Record<string, any>[] = [];
  for (const t of tours) {
    const sid = String(t.service_id);
    if (t.provider_id !== providerId) {
      failed.push({ serviceId: sid, reason: "no es un tour de Visolume" });
    } else if (t.status === "Inactivo") skippedInactive.push(sid);
    else if (!tabNameForDate(String(t.date))) {
      failed.push({
        serviceId: sid,
        reason: "fecha anterior a la primera pestaña oficial",
      });
    } else usable.push(t);
  }
  if (!usable.length) {
    return { created, existed, skippedInactive, failed, tabs: tabsOut };
  }

  const namesOf = async (table: string, ids: unknown[]) => {
    const map = new Map<string, string>();
    const uniq = [...new Set(ids.filter(Boolean) as string[])];
    for (const batch of chunkArray(uniq, 100)) {
      const { data, error } = await supabase
        .from(table).select("id, name").in("id", batch);
      if (error) throw new Error(`No pude leer '${table}': ${error.message}`);
      for (const r of (data ?? []) as { id: string; name: string }[]) {
        map.set(r.id, r.name);
      }
    }
    return map;
  };
  const [guideNames, opNames, provNames, leaderNames] = await Promise.all([
    namesOf(
      "guides",
      usable.flatMap((t) => [
        t.guide_lead_id,
        t.backup_1_id,
        t.backup_2_id,
        t.backup_3_id,
      ]),
    ),
    namesOf("tour_operators", usable.map((t) => t.tour_operator_id)),
    namesOf("providers", usable.map((t) => t.provider_id)),
    namesOf("tour_leaders", usable.map((t) => t.tour_leader_id)),
  ]);

  const metaRes = await gfetch(
    `${base}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`,
    { headers: authHeader },
  );
  if (!metaRes.ok) {
    throw new Error(`Error leyendo pestañas: ${await metaRes.text()}`);
  }
  const tabInfo = new Map<string, { sheetId: number; rowCount: number }>();
  for (const s of (await metaRes.json()).sheets ?? []) {
    tabInfo.set(s.properties.title, {
      sheetId: s.properties.sheetId,
      rowCount: s.properties.gridProperties?.rowCount ?? 1000,
    });
  }

  const byTab = new Map<string, Record<string, any>[]>();
  for (const t of usable) {
    const tab = tabNameForDate(String(t.date))!;
    byTab.set(tab, [...(byTab.get(tab) ?? []), t]);
  }

  for (const [tab, group] of byTab) {
    try {
      const info = tabInfo.get(tab);
      if (!info) throw new Error(`no existe la pestaña '${tab}' en el Sheet`);

      const { rows } = await readTab(base, authHeader, tab);
      const hIdx = headerRowIndex(rows);
      const { c } = mapColumns(rows[hIdx] || []);
      const doneCol = doneColOf(c.id);

      // ¿Qué tours ya tienen fila? (ID escrito, o ID derivado por el parser)
      const have = new Set<string>();
      rows.forEach((r, i) => {
        if (i <= hIdx) return;
        const v = clean(r?.[c.id])?.replace(/\s+/g, "");
        if (v) have.add(v);
      });
      try {
        for (const r of parseAgendaVisolume(rows).records) {
          have.add(r.service_id);
        }
      } catch {
        // sin filas interpretables
      }
      const toAdd = group
        .filter((t) => !have.has(String(t.service_id)))
        .sort((a, b) =>
          String(a.date).localeCompare(String(b.date)) ||
          String(a.service_id).localeCompare(String(b.service_id))
        );
      const alreadyThere = group.length - toAdd.length;
      existed += alreadyThere;
      if (!toAdd.length) {
        tabsOut.push({ tab, created: 0, existed: alreadyThere });
        continue;
      }
      const n = toAdd.length;

      const coreCols = [
        c.id,
        c.date,
        c.operator,
        c.type,
        c.leader,
        c.pax,
        c.provider,
      ].filter((i) => i !== -1);
      let lastRow = hIdx + 1;
      rows.forEach((r, i) => {
        if (i > hIdx && coreCols.some((ci) => !isBlankCell(r?.[ci]))) {
          lastRow = i + 1;
        }
      });
      let startRow = lastRow + 1;

      const idL = colLetter(c.id);
      const chkRes = await gfetch(
        `${base}/values/${
          encodeURIComponent(
            `${quoteTab(tab)}!${idL}${startRow}:${idL}${startRow + n + 50}`,
          )
        }?valueRenderOption=UNFORMATTED_VALUE`,
        { headers: authHeader },
      );
      if (chkRes.ok) {
        const vals: Cell[][] = (await chkRes.json()).values || [];
        let lastOffset = -1;
        vals.forEach((v, i) => {
          if (!isBlankCell(v?.[0])) lastOffset = i;
        });
        if (lastOffset !== -1) startRow += lastOffset + 1;
      }

      const needRows = startRow + n - 1;
      if (needRows > info.rowCount) {
        const grow = await gfetch(`${base}:batchUpdate`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({
            requests: [{
              appendDimension: {
                sheetId: info.sheetId,
                dimension: "ROWS",
                length: needRows - info.rowCount + 20,
              },
            }],
          }),
        });
        if (!grow.ok) {
          throw new Error(`error ampliando '${tab}': ${await grow.text()}`);
        }
        info.rowCount = needRows + 20;
      }

      const cols = new Map<number, unknown[]>();
      const setCol = (
        colIdx: number,
        fn: (t: Record<string, any>) => unknown,
      ) => {
        if (colIdx === -1) return;
        cols.set(colIdx, toAdd.map(fn));
      };
      const setColIfAny = (
        colIdx: number,
        fn: (t: Record<string, any>) => unknown,
      ) => {
        if (colIdx === -1) return;
        const vals = toAdd.map(fn);
        if (vals.some((v) => !isBlankCell(v))) cols.set(colIdx, vals);
      };
      const nm = (m: Map<string, string>, id: unknown) =>
        id ? m.get(String(id)) ?? "" : "";

      // ★ Casilla de la columna A: marcada si el tour ya está finalizado (con
      // el interruptor apagado, siempre desmarcada como antes).
      if (doneCol !== -1) {
        cols.set(
          doneCol,
          toAdd.map((t) => marksEnabled() ? isDoneRow(t) : false),
        );
      }
      setCol(c.id, (t) => t.service_id);
      setCol(c.date, (t) => dateSerial(t.date));
      setCol(
        c.start,
        (t) => t.start_time ? String(t.start_time).slice(0, 5) : "",
      );
      setCol(c.end, (t) => t.end_time ? String(t.end_time).slice(0, 5) : "");
      setCol(c.type, (t) => t.tour_type ?? "");
      setCol(c.operator, (t) => nm(opNames, t.tour_operator_id));
      setCol(c.leader, (t) => nm(leaderNames, t.tour_leader_id));
      setCol(c.phone, (t) => t.tour_leader_phone ?? "");
      setCol(c.provider, (t) => nm(provNames, t.provider_id));
      setCol(c.city, (t) => t.city ?? "");
      setCol(c.pax, (t) => t.pax ?? "");
      setCol(c.meeting, (t) => t.meeting_point ?? "");
      setCol(c.status, (t) => t.status ?? "");
      setCol(c.notes, (t) => t.notes ?? "");
      setCol(c.period, (t) => t.period ?? "");
      setColIfAny(c.lead, (t) => nm(guideNames, t.guide_lead_id));
      setColIfAny(c.backup1, (t) => nm(guideNames, t.backup_1_id));
      setColIfAny(c.backup2, (t) => nm(guideNames, t.backup_2_id));
      setColIfAny(c.backup3, (t) => nm(guideNames, t.backup_3_id));
      setColIfAny(c.arrival, (t) => t.arrival_time ?? "");
      setColIfAny(c.chargeGuide, (t) => t.charge_to_guide ?? "");
      setColIfAny(c.toInvoice, (t) => t.to_invoice ?? "");
      setColIfAny(c.localCommission, (t) => t.local_guide_commission ?? "");
      setColIfAny(c.noDirectPay, (t) => t.no_direct_payment ?? "");
      // "Comisión Gestión" no se escribe (es una fórmula en el Sheet).
      setCol(c.lastEdit, (t) => t.updated_at ?? new Date().toISOString());

      const data = [...cols.entries()].map(([colIdx, vals]) => ({
        range: `${quoteTab(tab)}!${colLetter(colIdx)}${startRow}:${
          colLetter(colIdx)
        }${startRow + n - 1}`,
        values: vals.map((v) => [v]),
      }));
      const wRes = await gfetch(`${base}/values:batchUpdate`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ valueInputOption: "RAW", data }),
      });
      if (!wRes.ok) {
        throw new Error(`error escribiendo en '${tab}': ${await wRes.text()}`);
      }

      // Formato (no fatal si falla): se copia de la última fila con datos
      try {
        const requests: unknown[] = [];
        const rng = (r0: number, r1: number, a: number, b: number) => ({
          sheetId: info.sheetId,
          startRowIndex: r0 - 1,
          endRowIndex: r1,
          startColumnIndex: a,
          endColumnIndex: b,
        });
        const width = Math.max(rows[hIdx]?.length ?? 0, c.id + 1);
        // Limpia combinaciones heredadas en las filas nuevas
        requests.push({
          unmergeCells: { range: rng(startRow, startRow + n - 1, 0, width) },
        });
        if (lastRow > hIdx + 1) {
          const paste = (a: number, b: number, pasteType: string) => ({
            copyPaste: {
              source: rng(lastRow, lastRow, a, b),
              destination: rng(startRow, startRow + n - 1, a, b),
              pasteType,
            },
          });
          requests.push(paste(0, width, "PASTE_FORMAT"));
          requests.push(paste(0, width, "PASTE_CONDITIONAL_FORMATTING"));
          const noValidation = new Set(
            [c.lead, c.backup1, c.backup2, c.backup3].filter((i) => i !== -1),
          );
          let start = -1;
          for (let col = 0; col <= width; col++) {
            const skip = col === width || noValidation.has(col);
            if (!skip && start === -1) start = col;
            if (skip && start !== -1) {
              requests.push(paste(start, col, "PASTE_DATA_VALIDATION"));
              start = -1;
            }
          }
        }
        // ★ PASTE_FORMAT copia también el tachado de la última fila: si esa
        // fila estaba cancelada, las nuevas nacerían tachadas. Se fija el
        // tachado de cada fila nueva según SU estado. En las filas de Club de
        // los 60 se saltan las columnas que luego se combinan (#1 + #2).
        // Va ANTES de las combinaciones.
        if (marksEnabled() && doneCol !== -1) {
          toAdd.forEach((t, k) =>
            requests.push(
              ...strikeRequests(
                info.sheetId,
                startRow + k,
                isCancelledRow(t),
                doneCol + 1,
                /^C60-/.test(String(t.service_id)) ? C60_MERGE_COLS : [],
              ),
            )
          );
        }
        if (doneCol !== -1) {
          requests.push({
            setDataValidation: {
              range: rng(startRow, startRow + n - 1, 0, 1),
              rule: { condition: { type: "BOOLEAN" }, strict: true },
            },
          });
        }
        if (tabInfo.has(GUIDE_LIST_TAB)) {
          for (const gc of [c.lead, c.backup1, c.backup2, c.backup3]) {
            if (gc === -1) continue;
            requests.push({
              setDataValidation: {
                range: rng(startRow, startRow + n - 1, gc, gc + 1),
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
        } else {
          console.warn(
            `'${tab}': no existe la pestaña '${GUIDE_LIST_TAB}', filas sin desplegable de guías`,
          );
        }
        if (c.date !== -1) {
          requests.push({
            repeatCell: {
              range: rng(startRow, startRow + n - 1, c.date, c.date + 1),
              cell: {
                userEnteredFormat: {
                  numberFormat: { type: "DATE", pattern: "d/m/yyyy" },
                },
              },
              fields: "userEnteredFormat.numberFormat",
            },
          });
        }
        // Club 60: combinar #1 con #2 en F, M y P
        toAdd.forEach((t, i) => {
          const sid = String(t.service_id);
          const next = toAdd[i + 1];
          if (
            /^C60-.*#1$/.test(sid) && next &&
            String(next.service_id) === sid.replace(/#1$/, "#2")
          ) {
            const r = startRow + i;
            for (const col of C60_MERGE_COLS) {
              requests.push({
                mergeCells: {
                  range: rng(r, r + 1, col, col + 1),
                  mergeType: "MERGE_ALL",
                },
              });
            }
          }
        });

        if (requests.length) {
          const fRes = await gfetch(`${base}:batchUpdate`, {
            method: "POST",
            headers: jsonHeaders,
            body: JSON.stringify({ requests }),
          });
          if (!fRes.ok) console.warn(`formato de '${tab}':`, await fRes.text());
        }
      } catch (e) {
        console.warn(`formato de '${tab}':`, e);
      }

      created += n;
      tabsOut.push({
        tab,
        created: n,
        existed: alreadyThere,
        firstRow: startRow,
      });
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      for (const t of group) {
        failed.push({
          serviceId: String(t.service_id),
          reason: `${tab}: ${reason}`,
        });
      }
    }
  }

  return { created, existed, skippedInactive, failed, tabs: tabsOut };
}

// ─── PUSH BD → SHEET (webhook de `tours`, UPDATE) ───────────────────────────
// La fila se localiza con el MISMO cálculo que el import (parseAgendaVisolume),
// no comparando el texto de la celda: así funcionan los IDs derivados
// (422315-1@PM) y los de Club 60 aún sin escribir.
async function pushTourToSheet(
  supabase: Db,
  accessToken: string,
  spreadsheetId: string,
  record: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const skip = (reason: string) => ({ success: true, skipped: true, reason });
  const serviceId = record.service_id as string | null;
  if (!serviceId) return skip("sin service_id");

  const providerId = await getProviderId(supabase);
  if (record.provider_id !== providerId) {
    return skip("no es un tour de Visolume");
  }

  const tab = tabNameForDate(String(record.date));
  if (!tab) return skip("fecha anterior a la primera pestaña oficial");

  const authHeader = { Authorization: `Bearer ${accessToken}` };
  const base = sheetsBase(spreadsheetId);

  let rows: Cell[][];
  let merges: MergeRange[];
  try {
    ({ rows, merges } = await readTab(base, authHeader, tab));
  } catch (e) {
    if (e instanceof TabMissingError) {
      return skip(`no existe la pestaña ${tab}`);
    }
    throw e;
  }

  let c: ColumnMap;
  let parsed: ReturnType<typeof parseAgendaVisolume>;
  try {
    c = mapColumns(rows[headerRowIndex(rows)] || []).c;
    parsed = parseAgendaVisolume(rows, { isOwnProvider: isOwnProviderName });
  } catch {
    return skip(`la pestaña ${tab} no tiene las cabeceras esperadas`);
  }

  const k = parsed.records.findIndex((r) => r.service_id === serviceId);
  if (k === -1) return skip(`service_id ${serviceId} no encontrado en ${tab}`);
  const rowIdx = parsed.meta[k].row - 1; // 0-based
  const excelRow = rowIdx + 1;
  const fillIdCell = parsed.meta[k].generated; // fila sin ID escrito todavía

  // Anti-bucle / anti-conflicto: solo escribir si la BD es claramente más nueva
  const sheetLastEdit = c.lastEdit !== -1
    ? parseDateTime(rows[rowIdx]?.[c.lastEdit])
    : null;
  const dbUpdatedAt = record.updated_at as string | null;
  if (sheetLastEdit && dbUpdatedAt) {
    const diff = new Date(dbUpdatedAt).getTime() -
      new Date(sheetLastEdit).getTime();
    if (diff < CONFLICT_TOLERANCE_MS) {
      return skip("Sheet igual o más reciente, no se pisa");
    }
  }

  const ids = {
    guide_lead_id: record.guide_lead_id as string | null,
    backup_1_id: record.backup_1_id as string | null,
    backup_2_id: record.backup_2_id as string | null,
    backup_3_id: record.backup_3_id as string | null,
    tour_operator_id: record.tour_operator_id as string | null,
    tour_leader_id: record.tour_leader_id as string | null,
  };
  const guideIds = [
    ids.guide_lead_id,
    ids.backup_1_id,
    ids.backup_2_id,
    ids.backup_3_id,
  ].filter(Boolean) as string[];
  type NameRow = { id: string; name: string };
  const none = Promise.resolve({ data: [] as NameRow[] });
  const [{ data: guideRows }, { data: opRows }, { data: leaderRows }] =
    await Promise.all([
      guideIds.length
        ? supabase.from("guides").select("id, name").in("id", guideIds)
        : none,
      ids.tour_operator_id
        ? supabase.from("tour_operators").select("id, name").eq(
          "id",
          ids.tour_operator_id,
        )
        : none,
      ids.tour_leader_id
        ? supabase.from("tour_leaders").select("id, name").eq(
          "id",
          ids.tour_leader_id,
        )
        : none,
    ]);
  const nameOf = (list: NameRow[] | null, id: string | null) =>
    id ? list?.find((r) => r.id === id)?.name ?? null : null;

  const writes: { range: string; values: unknown[][] }[] = [];
  const hiddenSkipped: string[] = [];
  const put = (colIdx: number, value: unknown) => {
    if (colIdx === -1) return;
    // Celdas combinadas (Club 60): solo se escribe en la celda ancla.
    if (hiddenMerged(merges, rowIdx, colIdx)) {
      hiddenSkipped.push(colLetter(colIdx));
      return;
    }
    writes.push({
      range: `${quoteTab(tab)}!${colLetter(colIdx)}${excelRow}`,
      values: [[value ?? ""]],
    });
  };
  // ★ Guías: si la BD no tiene guía en el puesto pero la celda trae un texto
  // que NO es un guía conocido, no se vacía (puede ser un nombre mal escrito
  // o una nota). Solo se vacía si el texto sí corresponde a un guía.
  let allGuidesCache: { id: string; name: string }[] | null = null;
  const putGuide = async (colIdx: number, id: string | null) => {
    if (colIdx === -1) return;
    if (!id) {
      const cur = rows[rowIdx]?.[colIdx];
      const text = cur === null || cur === undefined ? "" : String(cur).trim();
      if (text) {
        if (!allGuidesCache) {
          const { data } = await supabase.from("guides").select("id, name");
          allGuidesCache = (data ?? []) as { id: string; name: string }[];
        }
        if (!matchGuide(text, allGuidesCache)) return;
      }
    }
    put(colIdx, nameOf(guideRows, id));
  };
  const putIfSet = (colIdx: number, value: unknown) => {
    if (value !== null && value !== undefined && value !== "") {
      put(colIdx, value);
    }
  };

  if (fillIdCell) put(c.id, serviceId);
  put(c.date, dateSerial(record.date));
  put(c.start, record.start_time ? String(record.start_time).slice(0, 5) : "");
  put(c.end, record.end_time ? String(record.end_time).slice(0, 5) : "");
  put(c.type, record.tour_type);
  put(c.operator, nameOf(opRows, ids.tour_operator_id));
  put(c.leader, nameOf(leaderRows, ids.tour_leader_id));
  put(c.phone, record.tour_leader_phone);
  put(c.city, record.city);
  put(c.pax, record.pax);
  await putGuide(c.lead, ids.guide_lead_id);
  await putGuide(c.backup1, ids.backup_1_id);
  await putGuide(c.backup2, ids.backup_2_id);
  await putGuide(c.backup3, ids.backup_3_id);
  put(c.meeting, record.meeting_point);
  put(c.status, record.status);
  put(c.notes, record.notes);
  put(c.period, record.period);
  // La columna Proveedor no se reescribe: ya es "Visolume" y no cambia aquí.

  // ★ Casilla de la columna A: marcada si Finalizado (o completed_at);
  // desmarcada si no (también al cancelar). Cada fila de Club 60 tiene SU casilla.
  const doneCol = doneColOf(c.id);
  const marks = marksEnabled() && doneCol !== -1;
  const cancelled = isCancelledRow(record);
  if (marks) put(doneCol, isDoneRow(record));

  putIfSet(c.arrival, record.arrival_time);
  putIfSet(c.chargeGuide, record.charge_to_guide);
  putIfSet(c.toInvoice, record.to_invoice);
  putIfSet(c.localCommission, record.local_guide_commission);
  putIfSet(c.noDirectPay, record.no_direct_payment);
  // "Comisión Gestión" NO se escribe de vuelta (es una fórmula).
  if (c.lastEdit !== -1) {
    put(c.lastEdit, dbUpdatedAt ?? new Date().toISOString());
  }

  if (writes.length) {
    const wb = await gfetch(`${base}/values:batchUpdate`, {
      method: "POST",
      headers: { ...authHeader, "Content-Type": "application/json" },
      body: JSON.stringify({ valueInputOption: "RAW", data: writes }),
    });
    if (!wb.ok) {
      throw new Error(`Error escribiendo en Sheet: ${await wb.text()}`);
    }
  }

    // ★ Fotos: solo si el tour está finalizado (el botón "Finalizar tour" es lo
  // que las manda al Sheet). Orden: titular, back-ups y, al final, quien subió
  // pero ya no está asignado. Si no hay fotos, la celda no se toca.
  const photoCells: {
    col: number;
    cell: { text: string; runs: unknown[] };
  }[] = [];
  if (photoLinksEnabled() && isDoneRow(record)) {
    const paxMap = photoMap(record.pax_photo_url);
    const vouMap = photoMap(record.voucher_photo_url);

    // Nombres de quien subió foto y ya no está en ningún puesto
    const extraIds = [...Object.keys(paxMap), ...Object.keys(vouMap)]
      .filter((id) => !guideIds.includes(id));
    let extraRows: NameRow[] = [];
    if (extraIds.length) {
      const { data } = await supabase
        .from("guides").select("id, name").in("id", extraIds);
      extraRows = (data ?? []) as NameRow[];
    }
    const nameById = new Map<string, string>(
      [...(guideRows ?? []), ...extraRows].map((g) => [g.id, g.name]),
    );

    const entriesFor = (map: Record<string, string[]>) => {
      const order = [
        ids.guide_lead_id,
        ids.backup_1_id,
        ids.backup_2_id,
        ids.backup_3_id,
        ...Object.keys(map),
      ].filter((x): x is string => !!x && !!map[x]);
      return [...new Set(order)].map((gid) => ({
        name: nameById.get(gid) ?? "Guía",
        urls: map[gid],
      }));
    };

    for (
      const [col, map] of [
        [c.groupPhoto, paxMap],
        [c.voucher, vouMap],
      ] as const
    ) {
      // Celdas combinadas (Club 60): solo se escribe en la celda ancla.
      if (col === -1 || hiddenMerged(merges, rowIdx, col)) continue;
      const cell = buildLinkedCell(entriesFor(map));
      if (cell) photoCells.push({ col, cell });
    }
  }

  // Formato de fecha (la fecha va como número de serie) + ★ tachado según el
  // estado + ★ enlaces de fotos, en una sola llamada. No es fatal si falla.
  // ★ Club 60: el tachado se salta las columnas combinadas de esa fila, para
  // no tachar también el texto compartido con el tour hermano.
  const warnings: string[] = [];
  const dateOk = c.date !== -1 && !hiddenMerged(merges, rowIdx, c.date);
  if (dateOk || marks || photoCells.length) {
    try {
      const sheetId = await getSheetId(base, authHeader, spreadsheetId, tab);
      const reqs: unknown[] = [];
      if (dateOk) {
        reqs.push({
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: rowIdx,
              endRowIndex: rowIdx + 1,
              startColumnIndex: c.date,
              endColumnIndex: c.date + 1,
            },
            cell: {
              userEnteredFormat: {
                numberFormat: { type: "DATE", pattern: "d/m/yyyy" },
              },
            },
            fields: "userEnteredFormat.numberFormat",
          },
        });
      }
      if (marks) {
        reqs.push(
          ...strikeRequests(
            sheetId,
            excelRow,
            cancelled,
            doneCol + 1,
            mergedColsForRow(merges, rowIdx),
          ),
        );
      }
      for (const p of photoCells) {
        reqs.push(linkedCellRequest(sheetId, excelRow, p.col, p.cell));
      }
      const r = await gfetch(`${base}:batchUpdate`, {
        method: "POST",
        headers: { ...authHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ requests: reqs }),
      });
      if (!r.ok) {
        SHEET_ID_CACHE.delete(`${spreadsheetId}|${tab}`);
        throw new Error(
          `Error dando formato (fecha/tachado/fotos): ${await r.text()}`,
        );
      }
    } catch (e) {
      warnings.push(e instanceof Error ? e.message : String(e));
    }
  }
  return {
    success: true,
    written: writes.length,
    sheet: tab,
    row: excelRow,
    skippedMergedCells: hiddenSkipped,
    warnings,
  };
}

// ─── SERVIDOR ───────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Capa de seguridad opcional: secreto compartido en cabecera.
    if (!(await isAuthorized(req))) {
      return json({ error: "No autorizado." }, 401);
    }

    const clientEmail = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_EMAIL");
    let privateKey = Deno.env.get("GOOGLE_PRIVATE_KEY");
    if (!clientEmail || !privateKey) {
      throw new Error(
        "Faltan credenciales de Google Service Account en los Secrets.",
      );
    }
    privateKey = privateKey.replace(/\\n/g, "\n");

    const auth = new JWT({
      email: clientEmail,
      key: privateKey,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    const { access_token: token } = await auth.authorize();
    if (!token) throw new Error("Google no devolvió access_token.");
    const accessToken: string = token;
    const authHeader = { Authorization: `Bearer ${accessToken}` };

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json();
    const SHEET_ID = Deno.env.get("VISOLUME_SPREADSHEET_ID") ??
      DEFAULT_SPREADSHEET_ID;

    // Segunda capa: esta edge SOLO opera sobre el Sheet de Visolume.
    if (body.spreadsheetId && body.spreadsheetId !== SHEET_ID) {
      return json(
        { error: "Este endpoint solo opera sobre el Sheet de Visolume." },
        403,
      );
    }

    // ── append_tours ───────────────────────────────────────────────────────
    if (body.action === "append_tours") {
      if (Deno.env.get("VISOLUME_CREATE_ROWS") !== "true") {
        return json({
          success: true,
          skipped: true,
          reason: "VISOLUME_CREATE_ROWS no es 'true'",
        });
      }
      const ids: string[] = Array.isArray(body.serviceIds)
        ? body.serviceIds.filter((x: unknown) => typeof x === "string")
        : [];
      if (!ids.length) {
        return json({ success: true, created: 0, existed: 0, failed: [] });
      }
      if (ids.length > 500) {
        throw new Error(`Demasiados tours (${ids.length}). Máximo 500.`);
      }
      const result = await appendToursToSheet(
        supabase,
        accessToken,
        SHEET_ID,
        ids,
      );
      return json({ success: result.failed.length === 0, ...result });
    }

    // ── Webhook de `guides` → refrescar "Guías BD" ─────────────────────────
    if (
      body.table === "guides" &&
      (body.type === "INSERT" || body.type === "UPDATE" ||
        body.type === "DELETE")
    ) {
      if (
        body.type === "UPDATE" && body.old_record && body.record &&
        norm(body.old_record.name) === norm(body.record.name)
      ) {
        return json({
          success: true,
          skipped: true,
          reason: "el nombre del guía no cambió",
        });
      }
      const result = await syncGuideList(supabase, accessToken, SHEET_ID);
      return json({ success: true, ...result });
    }

    // ── Webhook de `tours` → push BD → Sheet ───────────────────────────────
    if (
      (body.type === "UPDATE" || body.type === "INSERT") &&
      body.table === "tours" && body.record
    ) {
      if (body.type === "INSERT") {
        return json({
          success: true,
          skipped: true,
          reason:
            "los INSERT no escriben en el Sheet: las filas nuevas las crea append_tours",
        });
      }
      return json(
        await pushTourToSheet(supabase, accessToken, SHEET_ID, body.record),
      );
    }

    const { action, dryRun } = body;
    const range: string | undefined = body.range;

    // ── sync_guide_list ────────────────────────────────────────────────────
    if (action === "sync_guide_list") {
      return json({
        success: true,
        ...(await syncGuideList(supabase, accessToken, SHEET_ID)),
      });
    }

    // ── import_tours (Sheet → BD) ──────────────────────────────────────────
    if (action === "import_tours") {
      const defaultTab = tabNameForDate(todayInBrussels());
      const tab = range ? unquoteTab(parseRangeStart(range).sheet) : defaultTab;
      if (!tab || !isOfficialTab(tab)) {
        throw new Error(
          `'${tab}' no es una pestaña oficial (<Mes> ${FIRST_OFFICIAL.year} desde Octubre). Las anteriores usan el formato antiguo.`,
        );
      }
      const sheetRange = quoteTab(tab);
      const base = sheetsBase(SHEET_ID);

      const { rows } = await readTab(base, authHeader, tab);
      if (rows.length < 2) {
        return json({
          success: true,
          importedCount: 0,
          message: "Sin filas de datos.",
        });
      }

      const parsed = parseAgendaVisolume(rows, {
        isOwnProvider: isOwnProviderName,
      });
      const {
        records,
        refs,
        meta,
        skipped,
        duplicates,
        generatedIds,
        missingColumns,
        ignoredHeaders,
      } = parsed;

      // ★ Casilla (A) y tachado: solo si el interruptor está activo y la
      // pestaña tiene la columna A. Si no se puede leer el formato, NO se
      // aplican marcas en este import (evita revertir estados por error).
      const doneCol = doneColOf(parsed.idCol);
      let marksOn = marksEnabled() && doneCol !== -1;
      let struckRows = new Set<number>();
      if (marksOn) {
        try {
          const dateCol = mapColumns(rows[headerRowIndex(rows)] || []).c.date;
          struckRows = await fetchStruckRows(
            base,
            authHeader,
            tab,
            [parsed.idCol, dateCol],
            rows.length,
          );
        } catch (e) {
          console.warn("marcas desactivadas en este import:", e);
          marksOn = false;
        }
      }

      const providerId = await getProviderId(supabase);
      const unmatched = new Set<string>();

      const { data: guideRows, error: guideErr } = await supabase
        .from("guides").select("id, name");
      if (guideErr) {
        throw new Error(`No pude leer 'guides': ${guideErr.message}`);
      }
      const allGuides = (guideRows ?? []) as { id: string; name: string }[];

      const leaderPhoneByName = new Map<string, string>();
      refs.forEach((r, i) => {
        const name = r.tour_leader_id;
        const phone = records[i].tour_leader_phone;
        if (name && phone && !leaderPhoneByName.has(norm(name))) {
          leaderPhoneByName.set(norm(name), phone);
        }
      });

      const operatorMap = await resolveOrCreateByName(
        supabase,
        "tour_operators",
        "name",
        refs.map((r) => r.tour_operator_id),
      );
      const leaderMap = await resolveOrCreateByName(
        supabase,
        "tour_leaders",
        "name",
        refs.map((r) => r.tour_leader_id),
        (name) => ({ phone: leaderPhoneByName.get(norm(name)) ?? null }),
      );

      // Texto entre paréntesis, p. ej. "(Graca)" = nota (guía correo), no un guía
      const isNote = (v: unknown) => /^\s*\(.*\)\s*$/.test(String(v ?? ""));
      const resolveGuide = (name: string | null, label: string) => {
        if (!name || isNote(name)) return null;
        const id = matchGuide(name, allGuides);
        if (!id) unmatched.add(`${label}: ${name}`);
        return id;
      };

      records.forEach((rec, i) => {
        const r = refs[i];
        rec.guide_lead_id = resolveGuide(r.guide_lead_id, "guide_lead_id");
        rec.backup_1_id = resolveGuide(r.backup_1_id, "backup_1_id");
        rec.backup_2_id = resolveGuide(r.backup_2_id, "backup_2_id");
        // Solo si la pestaña trae "Back Up 3"; si no, no se toca el valor de BD.
        if (parsed.columns.backup3) {
          rec.backup_3_id = resolveGuide(r.backup_3_id, "backup_3_id");
        }
        rec.tour_operator_id = r.tour_operator_id
          ? operatorMap.get(norm(r.tour_operator_id)) ?? null
          : null;
        rec.provider_id = providerId; // esta edge solo importa Visolume
        rec.tour_leader_id = r.tour_leader_id
          ? leaderMap.get(norm(r.tour_leader_id)) ?? null
          : null;
      });

      // Solo se importan las filas cuyo CONTENIDO cambió respecto a la BD
      // (así el eco del push BD → Sheet no se reimporta).
      const COMPARE_FIELDS = [
        "date",
        "start_time",
        "end_time",
        "tour_leader_phone",
        "tour_type",
        "city",
        "pax",
        "meeting_point",
        "status",
        "notes",
        "period",
        "tour_operator_id",
        "provider_id",
        "guide_lead_id",
        "backup_1_id",
        "backup_2_id",
        "tour_leader_id",
        "backup_3_id",
        "arrival_time",
        "charge_to_guide",
        "to_invoice",
        "local_guide_commission",
        "no_direct_payment",
        "management_commission",
      ] as const;
      const normCompare = (v: unknown): unknown => (v === undefined ? null : v);
      const recordsEqual = (
        a: Record<string, unknown>,
        b: Record<string, unknown>,
      ) =>
        COMPARE_FIELDS.every((f) =>
          a[f] === undefined ? true : normCompare(a[f]) === normCompare(b[f])
        );

      const existingByServiceId = new Map<string, Record<string, unknown>>();
      for (const batch of chunkArray(records.map((r) => r.service_id), 200)) {
        const { data: existingRows, error: existErr } = await supabase
          .from("tours")
          // ★ completed_at se lee para conservarlo / ponerlo / quitarlo
          .select(
            `service_id, updated_at, completed_at, ${
              COMPARE_FIELDS.join(", ")
            }`,
          )
          .in("service_id", batch);
        if (existErr) {
          throw new Error(
            `No pude comprobar tours existentes: ${existErr.message}`,
          );
        }
        for (
          const row of (existingRows ?? []) as unknown as Record<
            string,
            unknown
          >[]
        ) {
          existingByServiceId.set(row.service_id as string, row);
        }
      }

      // ★ PROTECCIÓN: si el Sheet trae un nombre que NO se reconoce, se conserva
      // el guía que ya hay en la BD (antes se guardaba null y se borraba).
      const keptGuides: string[] = [];
      records.forEach((rec, i) => {
        const ex = existingByServiceId.get(rec.service_id);
        if (!ex) return;
        const r = refs[i] as unknown as Record<string, string | null>;
        const slots = ["guide_lead_id", "backup_1_id", "backup_2_id"];
        if (parsed.columns.backup3) slots.push("backup_3_id");
        for (const k of slots) {
          const rawName = r[k];
          const recAny = rec as Record<string, unknown>;
          if (rawName && !/^\s*\(.*\)\s*$/.test(rawName) && !recAny[k] && ex[k]) {
            recAny[k] = ex[k];
            keptGuides.push(`${rec.service_id} ${k}: "${rawName}"`);
          }
        }
      });

      // ★ Estado final = texto de Estado + casilla (A) + tachado. Cada fila es
      // un tour propio, también las de Club 60 (#1 y #2 se marcan por separado:
      // la casilla y el tachado son de cada fila, no de las celdas combinadas).
      // completed_at se fija en TODOS los registros del lote (mismas claves en
      // el upsert masivo).
      if (marksOn) {
        records.forEach((rec, i) => {
          const sheetRow = meta[i].row; // 1-based, pestaña leída desde A1
          const ex = existingByServiceId.get(rec.service_id);
          rec.status = resolveStatus(
            rec.status,
            struckRows.has(sheetRow),
            isChecked(rows[sheetRow - 1]?.[doneCol]),
            ex?.status as string | null | undefined,
          );
          rec.completed_at = rec.status === COMPLETED_STATUS
            ? ((ex?.completed_at as string | null) ?? new Date().toISOString())
            : null;
        });
      }

      const unchangedSkipped: { row: number; serviceId: string }[] = [];
      const dbNewerSkipped: {
        row: number;
        serviceId: string;
        dbUpdatedAt: string;
        sheetLastEdit: string;
      }[] = [];
      const finalRecords: ParsedRecord[] = [];
      const finalMeta: typeof meta = [];
      records.forEach((rec, i) => {
        const existing = existingByServiceId.get(rec.service_id);
        if (existing && recordsEqual(rec, existing)) {
          unchangedSkipped.push({
            row: meta[i].row,
            serviceId: rec.service_id,
          });
          return;
        }
        // ★ GUARDIA DE FECHA: si la BD es claramente más nueva que la última
        // edición de ESTA fila en el Sheet, la fila del Sheet está desfasada
        // (alguien editó en la app y el Sheet aún no lo refleja). No se pisa.
        // Solo gana el Sheet en las filas que alguien editó de verdad ahí.
        // Mismo criterio que el push BD → Sheet (CONFLICT_TOLERANCE_MS).
        if (existing) {
          const sheetEdit = meta[i].sheetLastEdit;
          const dbAt = existing.updated_at as string | null;
          if (
            sheetEdit && dbAt &&
            new Date(dbAt).getTime() - new Date(sheetEdit).getTime() >
              CONFLICT_TOLERANCE_MS
          ) {
            dbNewerSkipped.push({
              row: meta[i].row,
              serviceId: rec.service_id,
              dbUpdatedAt: dbAt,
              sheetLastEdit: sheetEdit,
            });
            return;
          }
        }
        finalRecords.push(rec);
        finalMeta.push(meta[i]);
      });

      const report = {
        tab,
        generatedIds,
        skipped,
        duplicates,
        missingColumns,
        ignoredHeaders,
        unmatched: [...unmatched].sort(),
        keptGuides,
        unchangedSkipped,
        dbNewerSkipped,
        club60Rows: meta.filter((m) => m.club60).length,
        marksApplied: marksOn,
      };

      if (dryRun) {
        // ★ Detalle de lo que cambiaría, fila a fila (fecha, guías y otros campos)
        const gName = new Map(allGuides.map((g) => [g.id, g.name]));
        const showVal = (f: string, v: unknown) =>
          /^(guide_lead_id|backup_[123]_id)$/.test(f)
            ? (v ? gName.get(v as string) ?? String(v) : "—")
            : (v === null || v === undefined || v === "" ? "—" : String(v));
        const changes = finalRecords.map((rec, i) => {
          const ex = existingByServiceId.get(rec.service_id);
          const diff: string[] = [];
          if (!ex) diff.push("TOUR NUEVO");
          else {
            for (const f of COMPARE_FIELDS) {
              const a = (rec as Record<string, unknown>)[f];
              if (a === undefined) continue;
              if (normCompare(a) !== normCompare(ex[f])) {
                diff.push(`${f}: ${showVal(f, ex[f])} → ${showVal(f, a)}`);
              }
            }
          }
          return {
            row: finalMeta[i].row,
            date: rec.date,
            serviceId: rec.service_id,
            changes: diff,
          };
        });
        return json({
          success: true,
          dryRun: true,
          wouldImport: finalRecords.length,
          wouldWriteBackIds: generatedIds,
          changes,
          ...report,
          sample: finalRecords.slice(0, 3),
        });
      }

      const errors: string[] = [];
      let totalInserted = 0;
      const okIdx = new Set<number>();
      let offset = 0;
      for (const batch of chunkArray(finalRecords, 100)) {
        const { error } = await supabase.from("tours").upsert(batch, {
          onConflict: "service_id",
        });
        if (error) errors.push(error.message);
        else {
          totalInserted += batch.length;
          batch.forEach((_, k) => okIdx.add(offset + k));
        }
        offset += batch.length;
      }

      // Escribir de vuelta los IDs generados (TM-… y C60-…#n) en la celda
      const writeBack: { attempted: number; written: number; error?: string } =
        { attempted: 0, written: 0 };
      const toWrite = finalMeta
        .map((m, i) => ({ ...m, id: finalRecords[i].service_id, i }))
        .filter((m) => m.generated && okIdx.has(m.i));
      writeBack.attempted = toWrite.length;

      if (toWrite.length) {
        try {
          const col = colLetter(parsed.idCol);
          const data = toWrite.map((m) => ({
            range: `${sheetRange}!${col}${m.row}`,
            values: [[m.id]],
          }));
          const wb = await gfetch(`${base}/values:batchUpdate`, {
            method: "POST",
            headers: { ...authHeader, "Content-Type": "application/json" },
            body: JSON.stringify({ valueInputOption: "RAW", data }),
          });
          if (!wb.ok) throw new Error(`(${wb.status}) ${await wb.text()}`);
          writeBack.written = toWrite.length;
        } catch (e) {
          writeBack.error = e instanceof Error ? e.message : String(e);
        }
      }

      console.log(
        "import_tours visolume:",
        JSON.stringify({
          tab,
          parsed: records.length,
          upserted: totalInserted,
          unchanged: unchangedSkipped.length,
          dbNewerSkipped: dbNewerSkipped.length,
          marksApplied: marksOn,
          unmatched: report.unmatched,
          errors,
        }),
      );

      return json({
        success: errors.length === 0 && !writeBack.error,
        importedCount: totalInserted,
        totalParsed: records.length,
        ...report,
        writeBack,
        errors,
      });
    }

    // ── ★ sync_status_marks (BD → Sheet): backfill de casillas y tachado ───
    // Marca la casilla (A) de los tours Finalizados y tacha los Cancelados de
    // UNA pestaña. Ejecútalo ANTES de activar VISOLUME_STATUS_MARKS.
    // Parámetros: range (pestaña), dryRun, mode:
    //  · "merge" (por defecto): solo AÑADE marcas; nunca quita las que ya
    //    tenga el Sheet (las suyas se importan luego a la BD).
    //  · "overwrite": el Sheet queda IGUAL que la BD (también quita marcas).
    // Club 60: no se tachan las columnas combinadas de cada fila.
    if (action === "sync_status_marks") {
      if (!range) throw new Error("Se requiere 'range' (pestaña).");
      const tab = unquoteTab(parseRangeStart(range).sheet);
      if (!isOfficialTab(tab)) {
        throw new Error(`'${tab}' no es una pestaña oficial.`);
      }
      const overwrite = body.mode === "overwrite";
      const base = sheetsBase(SHEET_ID);

      const { rows, merges } = await readTab(base, authHeader, tab);
      const parsed = parseAgendaVisolume(rows, {
        isOwnProvider: isOwnProviderName,
      });
      const doneCol = doneColOf(parsed.idCol);
      if (doneCol === -1) {
        throw new Error("No hay columna de casillas (la A) en esta pestaña.");
      }

      const dbById = new Map<string, Record<string, any>>();
      for (
        const batch of chunkArray(parsed.records.map((r) => r.service_id), 100)
      ) {
        const { data, error } = await supabase
          .from("tours").select("service_id, status, completed_at")
          .in("service_id", batch);
        if (error) throw new Error(`No pude leer 'tours': ${error.message}`);
        for (const t of data ?? []) dbById.set(t.service_id, t);
      }

      const sheetId = await getSheetId(base, authHeader, SHEET_ID, tab);
      const colA = colLetter(doneCol);
      const writes: { range: string; values: unknown[][] }[] = [];
      const requests: unknown[] = [];
      let nDone = 0;
      let nCancelled = 0;

      parsed.records.forEach((rec, i) => {
        const t = dbById.get(rec.service_id);
        if (!t) return; // fila del Sheet que aún no está en la BD
        const row = parsed.meta[i].row; // 1-based
        const cancelled = isCancelledRow(t);
        const done = isDoneRow(t);
        if (done) nDone++;
        if (cancelled) nCancelled++;
        if (done || overwrite) {
          writes.push({
            range: `${quoteTab(tab)}!${colA}${row}`,
            values: [[done]],
          });
        }
        if (cancelled || overwrite) {
          requests.push(
            ...strikeRequests(
              sheetId,
              row,
              cancelled,
              doneCol + 1,
              mergedColsForRow(merges, row - 1),
            ),
          );
        }
      });

      if (dryRun) {
        return json({
          success: true,
          dryRun: true,
          tab,
          mode: overwrite ? "overwrite" : "merge",
          checksToWrite: writes.length,
          strikeRequests: requests.length,
          nDone,
          nCancelled,
        });
      }

      for (const chunk of chunkArray(writes, 200)) {
        const wRes = await gfetch(`${base}/values:batchUpdate`, {
          method: "POST",
          headers: { ...authHeader, "Content-Type": "application/json" },
          body: JSON.stringify({ valueInputOption: "RAW", data: chunk }),
        });
        if (!wRes.ok) {
          throw new Error(`Error escribiendo checks: ${await wRes.text()}`);
        }
      }
      for (const chunk of chunkArray(requests, 200)) {
        const fRes = await gfetch(`${base}:batchUpdate`, {
          method: "POST",
          headers: { ...authHeader, "Content-Type": "application/json" },
          body: JSON.stringify({ requests: chunk }),
        });
        if (!fRes.ok) {
          throw new Error(`Error aplicando tachado: ${await fRes.text()}`);
        }
      }
      return json({
        success: true,
        tab,
        mode: overwrite ? "overwrite" : "merge",
        checksWritten: writes.length,
        strikeRequestsApplied: requests.length,
        nDone,
        nCancelled,
      });
    }

    // ── get_assignable_guides ──────────────────────────────────────────────
    if (action === "get_assignable_guides") {
      if (!range) {
        throw new Error("Se requiere 'range' (nombre de la pestaña).");
      }
      const tab = unquoteTab(parseRangeStart(range).sheet);
      if (!isOfficialTab(tab)) {
        throw new Error(`'${tab}' no es una pestaña oficial.`);
      }
      const result = await getAssignableGuidesForSheet(
        supabase,
        accessToken,
        SHEET_ID,
        tab,
        body.fromDate,
      );
      return json({ success: true, ...result });
    }

    // ── create_monthly_agenda ──────────────────────────────────────────────
    if (action === "create_monthly_agenda") {
      const base = sheetsBase(SHEET_ID);
      // ★ Dos formas de crear un mes:
      //  · manual:true (botón "Añadir nuevo mes" del Sheet): el SIGUIENTE al
      //    último mes que exista.
      //  · sin manual (el temporizador automático del día 15): como siempre,
      //    el mes siguiente al de HOY; si ya existe, no hace nada.
      // Pon AUTO_CREATE_ENABLED = false para desactivar la automática.
      const AUTO_CREATE_ENABLED = true;
      const manual = body.manual === true;
      if (!manual && !AUTO_CREATE_ENABLED) {
        return json({
          success: true,
          skipped: true,
          reason: "Creación automática desactivada.",
        });
      }
      const MAX_MONTHS_AHEAD = 6; // el botón no crea más allá de hoy + 6 meses
      const now = new Date();

      const metaRes = await gfetch(
        `${base}?fields=sheets.properties(sheetId,title,index,gridProperties.rowCount)`,
        { headers: authHeader },
      );
      if (!metaRes.ok) {
        throw new Error(`Error leyendo pestañas: ${await metaRes.text()}`);
      }
      const sheetsInfo = (await metaRes.json()).sheets as {
        properties: {
          sheetId: number;
          title: string;
          index: number;
          gridProperties?: { rowCount?: number };
        };
      }[];

      let sourceTab: (typeof sheetsInfo)[number];
      let newTabName: string;
      if (manual) {
        // Mes nuevo = el siguiente al ÚLTIMO mes oficial que ya existe.
        const monthKey = (title: string) => {
          const m = /^(\S+) (\d{4})$/.exec(title.trim())!;
          return +m[2] * 12 + MESES.indexOf(m[1]);
        };
        const official = sheetsInfo.filter((s) =>
          isOfficialTab(s.properties.title)
        );
        if (!official.length) {
          throw new Error(
            "No encontré ninguna pestaña oficial de la que partir.",
          );
        }
        sourceTab = official.reduce((a, b) =>
          monthKey(b.properties.title) > monthKey(a.properties.title) ? b : a
        );
        const nextKey = monthKey(sourceTab.properties.title) + 1;
        newTabName = `${MESES[nextKey % 12]} ${Math.floor(nextKey / 12)}`;
        const nowKey = now.getUTCFullYear() * 12 + now.getUTCMonth();
        if (nextKey - nowKey > MAX_MONTHS_AHEAD) {
          throw new Error(
            `Ya hay pestañas hasta '${sourceTab.properties.title}'. No se crean meses con más de ${MAX_MONTHS_AHEAD} meses de antelación.`,
          );
        }
      } else {
        const curIdx = now.getUTCMonth();
        const nextIdx = (curIdx + 1) % 12;
        const nextYear = now.getUTCFullYear() + (curIdx === 11 ? 1 : 0);
        const currentTabName = `${MESES[curIdx]} ${now.getUTCFullYear()}`;
        newTabName = `${MESES[nextIdx]} ${nextYear}`;
        if (!isOfficialTab(newTabName)) {
          throw new Error(
            `'${newTabName}' queda fuera de las pestañas oficiales.`,
          );
        }
        const found = sheetsInfo.find((s) =>
          s.properties.title === currentTabName
        ) ?? sheetsInfo.find((s) => isOfficialTab(s.properties.title));
        if (!found) {
          throw new Error(
            "No encontré ninguna pestaña oficial de la que partir.",
          );
        }
        sourceTab = found;
      }
      if (sheetsInfo.some((s) => s.properties.title === newTabName)) {
        return json({ success: true, alreadyExists: true, tab: newTabName });
      }

      const dupRes = await gfetch(`${base}:batchUpdate`, {
        method: "POST",
        headers: { ...authHeader, "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: [{
            duplicateSheet: {
              sourceSheetId: sourceTab.properties.sheetId,
              insertSheetIndex: sourceTab.properties.index + 1,
              newSheetName: newTabName,
            },
          }],
        }),
      });
      if (!dupRes.ok) {
        throw new Error(`Error duplicando pestaña: ${await dupRes.text()}`);
      }
      const newProps = (await dupRes.json()).replies[0].duplicateSheet
        .properties;

      // Vaciar contenido (fila 1 intacta; las casillas quedan desmarcadas) y
      // DESCOMBINAR las filas de datos: las combinaciones de Club 60 son del
      // mes anterior, no de este. ★ También se quita el tachado heredado de las
      // filas canceladas del mes anterior (es formato: el clear no lo quita).
      const clearRes = await gfetch(
        `${base}/values/${
          encodeURIComponent(`${quoteTab(newTabName)}!A2:AZ10000`)
        }:clear`,
        { method: "POST", headers: authHeader },
      );
      if (!clearRes.ok) {
        throw new Error(`Error vaciando datos: ${await clearRes.text()}`);
      }
      const fmt = await gfetch(`${base}:batchUpdate`, {
        method: "POST",
        headers: { ...authHeader, "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: [
            {
              unmergeCells: {
                range: {
                  sheetId: newProps.sheetId,
                  startRowIndex: 1,
                  endRowIndex: newProps.gridProperties?.rowCount ?? 1000,
                },
              },
            },
            {
              repeatCell: {
                range: { sheetId: newProps.sheetId, startRowIndex: 1 },
                cell: {
                  userEnteredFormat: { textFormat: { strikethrough: false } },
                },
                fields: "userEnteredFormat.textFormat.strikethrough",
              },
            },
          ],
        }),
      });
      if (!fmt.ok) {
        console.warn("unmerge/tachado:", await fmt.text());
      }

      return json({
        success: true,
        tab: newTabName,
        duplicatedFrom: sourceTab.properties.title,
        sheetId: newProps.sheetId,
      });
    }

    return json({ error: "Acción no válida." }, 400);
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});