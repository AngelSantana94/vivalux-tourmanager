// ═══════════════════════════════════════════════════════════════════════════
// _shared/sheet-core.ts
// Lógica común a las edges de sincronización con Google Sheets.
// Es el bloque "PURE" de sync-google-sheets (Bespoke) + utilidades pequeñas.
// La edge de Visolume ya lo importa. La de Bespoke todavía lleva su copia
// local: migrarla es opcional y se puede hacer más adelante sin prisa.
// ═══════════════════════════════════════════════════════════════════════════
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type Db = SupabaseClient;
export type Cell = string | number | boolean | null | undefined;

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// ─── Texto ──────────────────────────────────────────────────────────────────
export const norm = (v: unknown): string =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export const clean = (v: unknown): string | null => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
};

export const slug = (v: unknown, max = 18): string =>
  norm(v).replace(/[^a-z0-9]+/g, "").slice(0, max).toUpperCase() || "X";

export const isBlankCell = (v: unknown) =>
  v == null || String(v).trim() === "";

// ─── Fechas y horas ─────────────────────────────────────────────────────────
function isoFromParts(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) return null;
  return dt.toISOString().slice(0, 10);
}

export function parseDate(v: Cell): string | null {
  if (typeof v === "number") {
    if (v < 36526 || v > 73050) return null;
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000)
      .toISOString().slice(0, 10);
  }
  const s = clean(v);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return isoFromParts(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (m) return isoFromParts(+m[3], +m[2], +m[1]);
  return null;
}

export function parseTime(v: Cell): string | null {
  if (typeof v === "number") {
    let minutes = Math.round((v - Math.floor(v)) * 1440);
    if (minutes === 0 || minutes >= 1440) return null;
    const h = Math.floor(minutes / 60);
    minutes = minutes % 60;
    return `${String(h).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`;
  }
  const s = clean(v);
  if (!s) return null;
  const m = s.match(/^(\d{1,2})\s*[:.h]\s*(\d{2})/i);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}:00`;
}

export function parseDateTime(v: Cell): string | null {
  if (typeof v === "number") {
    if (v < 1) return null;
    const days = Math.floor(v);
    const msOfDay = Math.round((v - days) * 86400000);
    const base = Date.UTC(1899, 11, 30);
    return new Date(base + days * 86400000 + msOfDay).toISOString();
  }
  const s = clean(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const dateSerial = (iso: unknown): number | string => {
  const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(iso ?? "");
  return Math.round(
    (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000,
  );
};

export function todayInBrussels(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" })
    .format(new Date());
}

// ─── Números / booleanos ────────────────────────────────────────────────────
export function parsePax(v: Cell): { pax: number | null; raw: string | null } {
  if (typeof v === "number") return { pax: Math.round(v), raw: null };
  const s = clean(v);
  if (!s) return { pax: null, raw: null };
  if (/^\d+$/.test(s)) return { pax: parseInt(s, 10), raw: null };
  const m = s.match(/^(\d+)/);
  return { pax: m ? parseInt(m[1], 10) : null, raw: s };
}

export function parseMoney(v: Cell): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = clean(v);
  if (!s) return null;
  const t = s
    .replace(/[€\s]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
}

export function parseYesNo(v: Cell): boolean | null {
  if (typeof v === "boolean") return v;
  const s = norm(v);
  if (!s) return null;
  if (["si", "s", "x", "true", "1", "yes"].includes(s)) return true;
  if (["no", "false", "0"].includes(s)) return false;
  return null;
}

export function parseArrival(v: Cell): string | null {
  if (typeof v === "number") {
    const t = parseTime(v);
    return t ? t.slice(0, 5) : null;
  }
  return clean(v);
}

export type SheetPeriod = "AM" | "PM" | "NT" | "FULLDAY";

export const normPeriod = (p: unknown): SheetPeriod =>
  p === "AM" || p === "PM" || p === "FULLDAY" ? p : "NT";

// ─── Columnas por cabecera ──────────────────────────────────────────────────
export function findCol(
  headers: string[],
  ...tests: Array<(h: string) => boolean>
): number {
  for (const t of tests) {
    const i = headers.findIndex(t);
    if (i !== -1) return i;
  }
  return -1;
}

export interface ColumnMap {
  id: number;
  date: number;
  start: number;
  end: number;
  type: number;
  operator: number;
  leader: number;
  phone: number;
  provider: number;
  city: number;
  pax: number;
  comments: number;
  lead: number;
  backup1: number;
  backup2: number;
  backup3: number;
  meeting: number;
  status: number;
  notes: number;
  period: number;
  groupPhoto: number;
  voucher: number;
  lastEdit: number;
  arrival: number;
  chargeGuide: number;
  toInvoice: number;
  localCommission: number;
  noDirectPay: number;
  mgmtCommission: number;
}

const CORE_COLUMNS: Record<string, string> = {
  operator: "Tour Operador",
  leader: "Guía acompañante",
  phone: "Teléf. TourLider",
  type: "Tipo",
  provider: "Proveedor",
  city: "Ciudad",
  pax: "Pax",
  lead: "Guía Lead",
  meeting: "Punto encuentro",
  status: "Estado",
};

export function mapColumns(
  rawHeaders: Cell[],
): { c: ColumnMap; missingColumns: string[]; ignoredHeaders: string[] } {
  const H = rawHeaders.map(norm);

  const c: ColumnMap = {
    id: findCol(H, (h) => h === "id servicio", (h) => h.includes("id servicio")),
    date: findCol(H, (h) => h === "fecha"),
    start: findCol(H, (h) => h === "inicio", (h) => h === "fechahorainicio"),
    end: findCol(H, (h) => h === "termino", (h) => h === "fechahoratermino"),
    type: findCol(H, (h) => h === "tipo"),
    operator: findCol(H, (h) => h === "tour operador"),
    leader: findCol(H, (h) => h === "guia acompanante"),
    phone: findCol(H, (h) => h.startsWith("telef") && h.includes("lider")),
    provider: findCol(H, (h) => h === "proveedor"),
    city: findCol(H, (h) => h === "ciudad"),
    pax: findCol(H, (h) => h === "pax"),
    comments: findCol(H, (h) => h.startsWith("come")),
    lead: findCol(H, (h) => h === "guia lead", (h) => h === "guia local 1"),
    backup1: findCol(H, (h) => h === "back up 1", (h) => h === "guia local 2"),
    backup2: findCol(H, (h) => h === "back up 2", (h) => h === "guia local 3"),
    backup3: findCol(H, (h) => h === "back up 3"),
    meeting: findCol(
      H,
      (h) => h === "punto encuentro",
      (h) => h === "encuentro",
    ),
    status: findCol(H, (h) => h === "estado"),
    notes: findCol(H, (h) => h === "notas"),
    period: findCol(H, (h) => h === "periodo"),
    groupPhoto: findCol(H, (h) => h === "foto grupo"),
    voucher: findCol(H, (h) => h === "voucher"),
    lastEdit: findCol(
      H,
      (h) => h.includes("ultimaedicion") || h.includes("ultima edicion"),
    ),
    arrival: findCol(H, (h) => h.startsWith("hora llegada")),
    chargeGuide: findCol(H, (h) => h === "cobrar al guia"),
    toInvoice: findCol(H, (h) => h === "facturar"),
    localCommission: findCol(H, (h) => h === "comision guia local"),
    noDirectPay: findCol(H, (h) => h === "sin pago directo"),
    mgmtCommission: findCol(H, (h) => h === "comision gestion"),
  };

  if (c.id === -1 || c.date === -1) {
    throw new Error(
      `No encontré la cabecera 'ID Servicio' y/o 'Fecha' (¿fueron renombradas?). Cabeceras leídas: ${
        rawHeaders.map(clean).filter(Boolean).join(", ") || "(ninguna)"
      }`,
    );
  }

  const missingColumns = Object.entries(CORE_COLUMNS)
    .filter(([key]) => (c as unknown as Record<string, number>)[key] === -1)
    .map(([, label]) => label);
  const used = new Set(Object.values(c).filter((i) => i !== -1));
  const ignoredHeaders = rawHeaders
    .map((h, i) => ({ h: clean(h), i }))
    .filter(({ h, i }) => h && !used.has(i) && !/^columna\d+$/i.test(h))
    .map(({ h }) => h as string);

  return { c, missingColumns, ignoredHeaders };
}

// ─── Tipos del parseo ───────────────────────────────────────────────────────
export interface ParsedRecord {
  service_id: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  tour_leader_phone: string | null;
  tour_type: string | null;
  city: string | null;
  pax: number | null;
  meeting_point: string | null;
  status: string;
  notes: string | null;
  period?: string;
  [k: string]: unknown;
}

export type RefField =
  | "tour_operator_id"
  | "provider_id"
  | "guide_lead_id"
  | "backup_1_id"
  | "backup_2_id"
  | "backup_3_id"
  | "tour_leader_id";

export interface ParseResult {
  records: ParsedRecord[];
  refs: Record<RefField, string | null>[];
  meta: {
    row: number;
    generated: boolean;
    sheetLastEdit: string | null;
    club60?: boolean;
  }[];
  idCol: number;
  skipped: { row: number; reason: string; id: string | null }[];
  duplicates: { row: number; original: string; assigned: string }[];
  generatedIds: number;
  missingColumns: string[];
  ignoredHeaders: string[];
  columns: { backup3: boolean };
}

export const GENERATED_ID_PREFIX = "TM-";

// ─── A1 ─────────────────────────────────────────────────────────────────────
export function colLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function parseRangeStart(
  range: string,
): { colIdx: number; row: number; sheet: string } {
  const bang = range.lastIndexOf("!");
  const sheet = bang === -1 ? range : range.slice(0, bang);
  const cells = bang === -1 ? "" : range.slice(bang + 1);
  const m = cells.match(/^\$?([A-Za-z]+)\$?(\d+)/);
  return {
    sheet,
    colIdx: m ? colIndex(m[1]) : 0,
    row: m ? parseInt(m[2], 10) : 1,
  };
}

// ─── Utilidades con red / BD ────────────────────────────────────────────────
export function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

// Petición a Google con reintento si hay límite de cuota (429) o error 5xx.
export async function gfetch(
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

// Supabase devuelve máx. 1000 filas por petición: se pagina.
export async function fetchAllPaged(
  build: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: any[] | null; error: { message: string } | null }>,
  label: string,
): Promise<any[]> {
  const out: any[] = [];
  const size = 1000;
  for (let from = 0;; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw new Error(`No pude leer '${label}': ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < size) break;
  }
  return out;
}

export async function resolveOrCreateByName(
  supabase: Db,
  table: string,
  nameColumn: string,
  names: (string | null)[],
  extraForInsert?: (name: string) => Record<string, unknown>,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();

  const { data, error } = await supabase.from(table).select(
    `id, ${nameColumn}`,
  );
  if (error) throw new Error(`No pude leer '${table}': ${error.message}`);
  for (const row of (data ?? []) as unknown as Record<string, string>[]) {
    map.set(norm(row[nameColumn]), row.id);
  }

  const uniqueNames = [...new Set(names.filter((n): n is string => !!n))];
  const missing = uniqueNames.filter((n) => !map.has(norm(n)));

  if (missing.length) {
    const rows = missing.map((n) => ({
      id: crypto.randomUUID(),
      [nameColumn]: n,
      ...(extraForInsert ? extraForInsert(n) : {}),
    }));
    const { data: inserted, error: insErr } = await supabase
      .from(table).insert(rows).select(`id, ${nameColumn}`);
    if (insErr) {
      throw new Error(`No pude crear en '${table}': ${insErr.message}`);
    }
    for (const row of (inserted ?? []) as unknown as Record<string, string>[]) {
      map.set(norm(row[nameColumn]), row.id);
    }
  }

  return map;
}