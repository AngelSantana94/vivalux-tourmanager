import "@supabase/functions-js/edge-runtime.d.ts";
import { JWT } from "npm:google-auth-library@9.1.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Margen para el push BD → Sheet (cuando asignas/editas algo en la webapp):
// si la diferencia entre "última edición del Sheet" y "updated_at de la BD"
// es menor a esto, no se pisa la fila. Ya NO se usa en el import Sheet → BD
// (ese lado compara contenido real, ver COMPARE_FIELDS más abajo) — solo
// queda aquí para el sentido contrario. Riesgo conocido y no resuelto
// todavía: si se editan varios campos casi seguidos desde la webapp, cada
// edición dispara el webhook con una "foto" de la fila en ese instante: si
// la foto más vieja termina de escribir en el Sheet después que la más
// nueva, puede revertir un campo. El arreglo simétrico al de Sheet → BD
// sería que el push-back vuelva a leer la fila fresca de la BD en vez de
// fiarse del snapshot del payload del webhook — pendiente si llega a dar
// problemas en la práctica.
const CONFLICT_TOLERANCE_MS = 5000;

// ===== PURE:START (lógica sin dependencias, testeable) ======================

type Cell = string | number | boolean | null | undefined;

// ★ ESTADOS ↔ MARCAS DEL SHEET
//  · Casilla de la columna A marcada  <-> status = COMPLETED_STATUS
//  · Fila tachada (formato nativo)    <-> status = CANCELLED_STATUS
// Tienen que ser EXACTAMENTE los valores que guarda la BD / webapp.
export const COMPLETED_STATUS = "Finalizado";
export const CANCELLED_STATUS = "Cancelado";

// ★ FRANJAS HORARIAS (tours.period). FULLDAY = día completo (AM + PM).
// Tienen que ser EXACTAMENTE los valores que guarda la BD / webapp.
export const PERIODS = ["AM", "PM", "NT", "FULLDAY"] as const;
export type Period = typeof PERIODS[number];

const norm = (v: unknown): string =>
  String(v ?? "")
    .replace(/[´`¨]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const clean = (v: unknown): string | null => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
};

// Como clean() pero conserva los saltos de línea (en el Sheet de Bruselas las
// Notas y "Hora y Punto de encuentro" son itinerarios de varias líneas).
export const cleanLines = (v: unknown): string | null => {
  const s = String(v ?? "").split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  return s === "" ? null : s;
};

// "am" | "Full day" | "FULL-DAY" | "fullday" | "día completo" -> franja canónica.
// Vacío o desconocido -> undefined.
export function parsePeriod(v: unknown): Period | undefined {
  const s = norm(v).replace(/[^a-z]/g, "").toUpperCase();
  if (s === "FULLDAY" || s === "FULL" || s === "DIACOMPLETO") return "FULLDAY";
  return s === "AM" || s === "PM" || s === "NT" ? s : undefined;
}

const slug = (v: unknown, max = 18): string =>
  norm(v).replace(/[^a-z0-9]+/g, "").slice(0, max).toUpperCase() || "X";

function isoFromParts(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) return null;
  return dt.toISOString().slice(0, 10);
}

// Acepta número de serie de Sheets/Excel, "2026-09-03", "03/09/2026" (día/mes/año)
function parseDate(v: Cell): string | null {
  if (typeof v === "number") {
    if (v < 36526 || v > 73050) return null; // fuera de 2000-2099 => basura (#VALUE!, etc.)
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

// Acepta fracción de día (0.5 = 12:00), fecha+hora serial, "11:30", "11.30", "11h30"
function parseTime(v: Cell): string | null {
  if (typeof v === "number") {
    let minutes = Math.round((v - Math.floor(v)) * 1440);
    if (minutes === 0 || minutes >= 1440) return null;
    const h = Math.floor(minutes / 60);
    minutes = minutes % 60;
    return `${String(h).padStart(2, "0")}:${
      String(minutes).padStart(2, "0")
    }:00`;
  }
  const s = clean(v);
  if (!s) return null;
  const m = s.match(/^(\d{1,2})\s*[:.h]\s*(\d{2})/i);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}:00`;
}

// Fecha+hora en una sola celda (columna "ÚltimaEdición"): serial con parte
// entera = días y decimal = hora del día, igual que Sheets guarda cualquier
// datetime. Devuelve ISO completo (con hora), no solo la fecha.
function parseDateTime(v: Cell): string | null {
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

// "26/40" -> 26 | "/35" -> null | "2 guias" -> 2 | 19 -> 19
function parsePax(v: Cell): { pax: number | null; raw: string | null } {
  if (typeof v === "number") return { pax: Math.round(v), raw: null };
  const s = clean(v);
  if (!s) return { pax: null, raw: null };
  if (/^\d+$/.test(s)) return { pax: parseInt(s, 10), raw: null };
  const m = s.match(/^(\d+)/);
  return { pax: m ? parseInt(m[1], 10) : null, raw: s };
}

// 15 | "15" | "15,50" | "€ 15" | "1.200,50" -> número; texto raro -> null
function parseMoney(v: Cell): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = clean(v);
  if (!s) return null;
  const t = s
    .replace(/[€\s]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "") // puntos de miles
    .replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
}

// checkbox de Sheets (true/false) o "SI"/"NO"; vacío o raro -> null
function parseYesNo(v: Cell): boolean | null {
  if (typeof v === "boolean") return v;
  const s = norm(v);
  if (!s) return null;
  if (["si", "s", "x", "true", "1", "yes"].includes(s)) return true;
  if (["no", "false", "0"].includes(s)) return false;
  return null;
}

// '11:15/11:30' se guarda tal cual; si alguien mete una hora real, "HH:MM".
// Un entero suelto (12) se entiende como "las 12h".
function parseArrival(v: Cell): string | null {
  if (typeof v === "number") {
    if (Number.isInteger(v) && v >= 1 && v < 24) return `${v}:00`;
    const t = parseTime(v);
    return t ? t.slice(0, 5) : null;
  }
  return clean(v);
}

// Devuelve el índice de la primera columna que cumple el primer test que tenga coincidencias
function findCol(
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
  language: number;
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
  visit: number; // "Visita o Tour"  -> tours.visita_o_tour
  lunch: number; // "Almuerzo"       -> tours.almuerzo
  dinner: number; // "Cena"          -> tours.cena
  transport: number; // "Transporte"  -> tours.transporte
  transportContact: number; // "Contacto Transporte" (el Sheet lo escribe "Tranporte") -> tours.contacto_transporte
  done: number; // ★ casilla de la columna A (sin cabecera) = tour finalizado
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

// Localiza las columnas SIEMPRE por el texto de su cabecera, nunca por
// posición — reordenar columnas o añadir nuevas no afecta. Compartida entre
// el parseo de import y la localización de celdas para el push de vuelta.
export function mapColumns(
  rawHeaders: Cell[],
): {
  c: ColumnMap;
  missingColumns: string[];
  ignoredHeaders: string[];
  ignoredCols: { h: string; i: number }[];
} {
  const H = rawHeaders.map(norm);

  const c: ColumnMap = {
    id: findCol(
      H,
      (h) => h === "id servicio",
      (h) => h.includes("id servicio"),
    ),
    date: findCol(H, (h) => h === "fecha"),
    start: findCol(H, (h) => h === "inicio", (h) => h === "fechahorainicio"),
    end: findCol(H, (h) => h === "termino", (h) => h === "fechahoratermino"),
    type: findCol(H, (h) => h === "tipo"),
    // "Idioma" (las pestañas antiguas lo traen como "Idioma " con espacio: norm lo recorta)
    language: findCol(H, (h) => h === "idioma" || h === "idiomas"),
    operator: findCol(H, (h) => h === "tour operador"),
    // Bruselas: "Guía acompañante o Cliente"
    leader: findCol(
      H,
      (h) => h === "guia acompanante",
      (h) => h.startsWith("guia acompanante"),
    ),
    // Bruselas: columna "Teléfono" a secas (ojo: "Telefono Guía Principal" es otra)
    phone: findCol(
      H,
      (h) => h.startsWith("telef") && h.includes("lider"),
      (h) => h === "telefono",
    ),
    provider: findCol(H, (h) => h === "proveedor"),
    city: findCol(H, (h) => h === "ciudad"),
    pax: findCol(H, (h) => h === "pax"),
    comments: findCol(H, (h) => h.startsWith("come")), // "Comentarios" y el typo "Comemtarios"
    lead: findCol(H, (h) => h === "guia lead", (h) => h === "guia local 1"),
    backup1: findCol(H, (h) => h === "back up 1", (h) => h === "guia local 2"),
    backup2: findCol(H, (h) => h === "back up 2", (h) => h === "guia local 3"),
    backup3: findCol(H, (h) => h === "back up 3"),
    // La cabecera pasó de "Punto encuentro" a "encuentro": se aceptan las dos.
    // También "Punto de Encuentro" (Brujas, Nov) y "Hora y Punto de encuentro"
    // (Bruselas).
    meeting: findCol(
      H,
      (h) => h === "punto encuentro",
      (h) => h === "encuentro",
      (h) => h === "punto de encuentro",
      (h) => h.includes("encuentro"),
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
    visit: findCol(H, (h) => h === "visita o tour"),
    lunch: findCol(H, (h) => h === "almuerzo"),
    dinner: findCol(H, (h) => h === "cena"),
    transport: findCol(H, (h) => h === "transporte"),
    transportContact: findCol(
      H,
      (h) => h === "contacto transporte",
      (h) => h === "contacto tranporte", // typo tal cual está en el Sheet
    ),
    done: -1,
  };

  if (c.id === -1 || c.date === -1) {
    throw new Error(
      `No encontré la cabecera 'ID Servicio' y/o 'Fecha' (¿fueron renombradas?). Cabeceras leídas: ${
        rawHeaders.map(clean).filter(Boolean).join(", ") || "(ninguna)"
      }`,
    );
  }

  // ★ La casilla es siempre la columna A, y solo si el ID no está en la A.
  c.done = c.id > 0 ? 0 : -1;

  const missingColumns = Object.entries(CORE_COLUMNS)
    .filter(([key]) => (c as unknown as Record<string, number>)[key] === -1)
    .map(([, label]) => label);
  const used = new Set(Object.values(c).filter((i) => i !== -1));
  const ignoredCols = rawHeaders
    .map((h, i) => ({ h: clean(h), i }))
    .filter(({ h, i }) => h && !used.has(i) && !/^columna\d+$/i.test(h)) as {
      h: string;
      i: number;
    }[];
  const ignoredHeaders = ignoredCols.map(({ h }) => h);

  return { c, missingColumns, ignoredHeaders, ignoredCols };
}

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

type RefField =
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
    // ★ null = no se pudo / no se quiso leer (sin columna A o sin info de formato)
    struck: boolean | null; // fila tachada
    done: boolean | null; // casilla de la columna A marcada
  }[];
  idCol: number;
  cols: { id: number; date: number; done: number };
  skipped: { row: number; reason: string; id: string | null }[];
  duplicates: { row: number; original: string; assigned: string }[];
  generatedIds: number;
  missingColumns: string[];
  ignoredHeaders: string[];
  columns: { backup3: boolean };
}

// ★ Estado final de una fila combinando texto de "Estado", casilla y tachado.
//   Prioridad: tachado > casilla > texto.
//   · Tachar / marcar              -> Cancelado / Finalizado.
//   · Destachar / desmarcar        -> deja de ser Cancelado / Finalizado
//     (solo si la BD lo tenía así y el texto de Estado sigue siendo el viejo).
//   · Escribir "Cancelado" o "Finalizado" a mano en Estado se respeta; el
//     push-back de la BD luego tacha / marca la fila para que cuadre.
export function resolveStatus(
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

export const GENERATED_ID_PREFIX = "TM-";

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

export interface ParseOptions {
  struckRows?: Set<number>; // filas (1-based, relativas al rango leído) tachadas
  // Valores por defecto cuando la celda viene vacía. Si no se indican, los de
  // siempre (Brujas): ciudad "Brugge", encuentro "Bargeplein". null = sin valor.
  defaultCity?: string | null;
  defaultMeeting?: string | null;
  keepLines?: boolean; // conservar saltos de línea en notas / encuentro
  // Guardar en `sheet_extra` {cabecera: valor} TODAS las columnas que no tienen
  // equivalente en `tours` (Transporte, Almuerzo, Cena, Visita o Tour…).
  collectExtra?: boolean;
}

export function parseAgenda(
  rows: Cell[][],
  opts?: ParseOptions,
): ParseResult {
  const skipped: ParseResult["skipped"] = [];
  const duplicates: ParseResult["duplicates"] = [];
  const records: ParsedRecord[] = [];
  const refs: ParseResult["refs"] = [];
  const meta: ParseResult["meta"] = [];

  let hIdx = rows.findIndex((r) =>
    r.some((c) => norm(c).includes("id servicio"))
  );
  if (hIdx === -1) hIdx = 0;
  const rawHeaders = rows[hIdx] || [];
  const { c, missingColumns, ignoredHeaders, ignoredCols } = mapColumns(
    rawHeaders,
  );
  // Clave = texto de la cabecera (si se repite: "X (2)").
  const extraKeys = (() => {
    const seen = new Map<string, number>();
    return ignoredCols.map(({ h, i }) => {
      const k = (seen.get(h) ?? 0) + 1;
      seen.set(h, k);
      return { key: k > 1 ? `${h} (${k})` : h, i };
    });
  })();
  const extraOf = (r: Cell[]): Record<string, Cell> => {
    const o: Record<string, Cell> = {};
    for (const { key, i } of extraKeys) {
      const v = r[i];
      if (v == null || (typeof v === "string" && v.trim() === "")) continue;
      o[key] = typeof v === "string" ? cleanLines(v) : v;
    }
    return o;
  };

  const get = (r: Cell[], i: number): Cell => (i === -1 ? null : r[i]);
  const text = opts?.keepLines ? cleanLines : clean;
  const defCity = opts?.defaultCity !== undefined ? opts.defaultCity : "Brugge";
  const defMeeting = opts?.defaultMeeting !== undefined
    ? opts.defaultMeeting
    : "Bargeplein";

  for (let n = hIdx + 1; n < rows.length; n++) {
    const r = rows[n] || [];
    const excelRow = n + 1;

    const rawId = clean(get(r, c.id));
    const operator = clean(get(r, c.operator));
    const leader = clean(get(r, c.leader));

    if (
      !rawId && !operator && !leader &&
      (get(r, c.date) == null || get(r, c.date) === "")
    ) continue;
    if (
      rawId && (/^columna\d+$/i.test(rawId) || norm(rawId) === "id servicio")
    ) continue;

    const date = parseDate(get(r, c.date));
    if (!date) {
      skipped.push({
        row: excelRow,
        id: rawId,
        reason: `Fecha inválida o vacía (${JSON.stringify(get(r, c.date))})`,
      });
      continue;
    }

    const generated = !rawId || /^sin\s*id$/i.test(rawId);
    const service_id = generated
      ? `${GENERATED_ID_PREFIX}${date.replace(/-/g, "")}-${slug(operator, 8)}-${
        slug(leader, 14)
      }`
      : rawId!.replace(/\s+/g, "");

    const { pax, raw: paxRaw } = parsePax(get(r, c.pax));
    const noteParts = [
      text(get(r, c.notes)),
      text(get(r, c.comments)),
      paxRaw ? `Pax original: ${paxRaw}` : null,
    ].filter(Boolean) as string[];

    const period = parsePeriod(get(r, c.period));

    records.push({
      service_id,
      date,
      start_time: parseTime(get(r, c.start)),
      end_time: parseTime(get(r, c.end)),
      tour_leader_phone: clean(get(r, c.phone)),
      // "SIN ID" en la columna Tipo no es un tipo de tour
      tour_type: (() => {
        const t = clean(get(r, c.type));
        return t && /^sin\s*id$/i.test(t) ? null : t;
      })(),
      city: clean(get(r, c.city)) ?? defCity,
      pax,
      meeting_point: text(get(r, c.meeting)) ?? defMeeting,
      // Texto de la columna Estado; el import lo combina después con la
      // casilla y el tachado (resolveStatus).
      status: clean(get(r, c.status)) ?? "Confirmado",
      notes: noteParts.length
        ? noteParts.join(opts?.keepLines ? "\n" : " | ")
        : null,
      ...(period ? { period } : {}),
      ...(opts?.collectExtra ? { sheet_extra: extraOf(r) } : {}),
      // ★ Idioma del tour. Igual que las columnas de abajo: solo si ESA pestaña
      // tiene la cabecera "Idioma" (Octubre/Septiembre no la tienen y no se tocan).
      ...(c.language !== -1
        ? { language: canonLanguage(get(r, c.language)) }
        : {}),
      // Solo se incluyen si ESA pestaña tiene la cabecera. Así, reimportar
      // Septiembre o anteriores nunca pone a null un dato que vino de Octubre.
      ...(c.arrival !== -1
        ? { arrival_time: parseArrival(get(r, c.arrival)) }
        : {}),
      ...(c.chargeGuide !== -1
        ? { charge_to_guide: parseMoney(get(r, c.chargeGuide)) }
        : {}),
      ...(c.toInvoice !== -1 ? { to_invoice: clean(get(r, c.toInvoice)) } : {}),
      ...(c.localCommission !== -1
        ? { local_guide_commission: parseMoney(get(r, c.localCommission)) }
        : {}),
      ...(c.noDirectPay !== -1
        ? { no_direct_payment: parseYesNo(get(r, c.noDirectPay)) }
        : {}),
      ...(c.mgmtCommission !== -1
        ? { management_commission: parseMoney(get(r, c.mgmtCommission)) }
        : {}),
      // ★ Solo si ESA pestaña trae la cabecera (Brujas no: sus tours quedan en
      // NULL y nunca se tocan).
      ...(c.visit !== -1 ? { visita_o_tour: text(get(r, c.visit)) } : {}),
      ...(c.lunch !== -1 ? { almuerzo: text(get(r, c.lunch)) } : {}),
      ...(c.dinner !== -1 ? { cena: text(get(r, c.dinner)) } : {}),
      ...(c.transport !== -1 ? { transporte: text(get(r, c.transport)) } : {}),
      ...(c.transportContact !== -1
        ? { contacto_transporte: text(get(r, c.transportContact)) }
        : {}),
    });
    meta.push({
      row: excelRow,
      generated,
      sheetLastEdit: parseDateTime(get(r, c.lastEdit)),
      struck: opts?.struckRows ? opts.struckRows.has(excelRow) : null,
      done: c.done !== -1 ? parseYesNo(get(r, c.done)) === true : null,
    });
    refs.push({
      tour_operator_id: operator,
      provider_id: clean(get(r, c.provider)),
      guide_lead_id: clean(get(r, c.lead)),
      backup_1_id: clean(get(r, c.backup1)),
      backup_2_id: clean(get(r, c.backup2)),
      backup_3_id: clean(get(r, c.backup3)),
      tour_leader_id: leader,
    });
  }

  const seen = new Map<string, number>();
  records.forEach((rec, i) => {
    const base = rec.service_id;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    if (count === 0) return;
    if (meta[i].generated) {
      rec.service_id = `${base}-${count + 1}`;
    } else {
      const withDate = `${base}@${rec.date}`;
      rec.service_id = seen.has(withDate)
        ? `${withDate}#${count + 1}`
        : withDate;
      duplicates.push({
        row: meta[i].row,
        original: base,
        assigned: rec.service_id,
      });
    }
    seen.set(rec.service_id, 1);
  });

  return {
    records,
    refs,
    meta,
    idCol: c.id,
    cols: { id: c.id, date: c.date, done: c.done },
    skipped,
    duplicates,
    generatedIds: meta.filter((m) => m.generated).length,
    missingColumns,
    ignoredHeaders,
    columns: { backup3: c.backup3 !== -1 },
  };
}

// ---------------------------------------------------------------------------
// GUÍAS LOCALES (pestaña "Base_Guías Locales")
// ---------------------------------------------------------------------------
const LANG_CANON: Record<string, string> = {
  espanol: "Español",
  castellano: "Español",
  ingles: "Inglés",
  english: "Inglés",
  frances: "Francés",
  neerlandes: "Neerlandés",
  holandes: "Neerlandés",
  portugues: "Portugués",
  italiano: "Italiano",
  aleman: "Alemán",
};

// Idioma de un TOUR (una sola celda, texto). Si es uno de los conocidos se
// guarda con el mismo nombre canónico que usan los guías ("Español", "Inglés"…),
// para poder cruzarlos después; si no, se guarda tal cual.
export function canonLanguage(v: Cell): string | null {
  const s = clean(v);
  if (!s) return null;
  return LANG_CANON[norm(s)] ?? s;
}

export function parseLanguages(
  v: Cell,
): { languages: string[] | null; unknown: string[]; uncertain: boolean } {
  const s = clean(v);
  if (!s) return { languages: null, unknown: [], uncertain: false };
  const uncertain = s.includes("?");
  const out: string[] = [];
  const unknown: string[] = [];
  for (const part of s.replace(/\?/g, "").split(/[\/,;+&\-]|\sy\s/i)) {
    const t = clean(part);
    if (!t) continue;
    const canon = LANG_CANON[norm(t)];
    const value = canon ?? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
    if (!canon) unknown.push(t);
    if (!out.includes(value)) out.push(value);
  }
  return { languages: out.length ? out : null, unknown, uncertain };
}

export interface ParsedGuide {
  name: string;
  city: string | null;
  languages: string[] | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
}

export function parseGuides(rows: Cell[][]): {
  guides: ParsedGuide[];
  skipped: { row: number; reason: string }[];
  warnings: string[];
} {
  const skipped: { row: number; reason: string }[] = [];
  const warnings: string[] = [];
  const guides: ParsedGuide[] = [];

  const hIdx = rows.findIndex((r) => r.some((c) => norm(c) === "nombre"));
  if (hIdx === -1) {
    throw new Error("No encontré la cabecera 'Nombre' en la pestaña de guías.");
  }
  const H = rows[hIdx].map(norm);
  const c = {
    name: findCol(H, (h) => h === "nombre"),
    city: findCol(H, (h) => h === "origen", (h) => h === "ciudad"),
    lang: findCol(H, (h) => h === "idioma" || h === "idiomas"),
    email: findCol(H, (h) => h === "email" || h === "correo"),
    phone: findCol(H, (h) => h.startsWith("telef")),
    notes: findCol(H, (h) => h === "observaciones" || h === "notas"),
  };
  const get = (r: Cell[], i: number): Cell => (i === -1 ? null : r[i]);

  const seen = new Set<string>();
  for (let n = hIdx + 1; n < rows.length; n++) {
    const r = rows[n] || [];
    const name = clean(get(r, c.name));
    if (!name) continue;
    const key = norm(name);
    if (seen.has(key)) {
      skipped.push({
        row: n + 1,
        reason: `Nombre repetido en la hoja: ${name}`,
      });
      continue;
    }
    seen.add(key);

    const { languages, unknown, uncertain } = parseLanguages(get(r, c.lang));
    if (unknown.length) {
      warnings.push(`${name}: idioma no reconocido (${unknown.join(", ")})`);
    }
    if (uncertain) {
      warnings.push(`${name}: el idioma tenía un '?' en la hoja, revisar`);
    }

    let email = clean(get(r, c.email))?.toLowerCase() ?? null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      warnings.push(
        `${name}: email con formato raro (${email}), se dejó vacío`,
      );
      email = null;
    }

    guides.push({
      name,
      city: clean(get(r, c.city)),
      languages,
      email,
      phone: clean(get(r, c.phone)),
      notes: clean(get(r, c.notes)),
    });
  }
  return { guides, skipped, warnings };
}

export function fillBlankPatch(
  existing: Record<string, unknown>,
  incoming: ParsedGuide,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const f of ["city", "email", "phone", "notes"] as const) {
    const cur = existing[f];
    if ((cur == null || String(cur).trim() === "") && incoming[f]) {
      patch[f] = incoming[f];
    }
  }
  const curLang = existing["languages"] as unknown[] | null;
  if ((!curLang || curLang.length === 0) && incoming.languages) {
    patch["languages"] = incoming.languages;
  }
  return patch;
}

// ─── EMPAREJAR GUÍAS LOCALES (Sheet ↔ BD) ───────────────────────────────────
// Orden: nombre exacto → alias → coincidencia única por palabras. Si hay duda
// (varios candidatos) NO se asigna a nadie: se informa como "ambiguous".
export const GUIDE_ALIASES: Record<string, string> = {
  // alias (ya normalizado) -> nombre tal como está en la BD
  "mariajo": "María José",
  "mariajo de rojas": "María José",
  "maria jo": "María José",
  "gia": "Gianina",
  // ★ Variantes que aparecen en las agendas (el destino debe existir en la BD
  //   con ESE nombre; si no existe, el alias simplemente no se aplica).
  "juanan": "Juan Antonio Durán",
  "sabrina rizello": "Sabrina Rizzello",
  "paulina rosas": "Paulina Rosa",
  "paulina de rosas": "Paulina Rosa",
  "sofia diaz": "Sofia Mariana",
  "sofia dias": "Sofia Mariana",
};

export const gnorm = (v: unknown): string =>
  norm(v).replace(/[^a-z0-9]+/g, " ").trim();
const gtokens = (v: unknown): string[] => gnorm(v).split(" ").filter(Boolean);
// "m" (inicial) casa con "martinez"
const tokEq = (a: string, b: string) =>
  a === b || (a.length === 1 && b.startsWith(a)) ||
  (b.length === 1 && a.startsWith(b));

export interface GuideMatch {
  id: string | null;
  how: "exact" | "alias" | "fuzzy" | "ambiguous" | "none";
  candidates: string[];
}

export function matchGuide(
  raw: unknown,
  guides: { id: string; name: string }[],
): GuideMatch {
  const key = gnorm(raw);
  if (!key) return { id: null, how: "none", candidates: [] };

  const byKey = new Map<string, { id: string; name: string }>();
  for (const g of guides) byKey.set(gnorm(g.name), g);

  const exact = byKey.get(key);
  if (exact) return { id: exact.id, how: "exact", candidates: [exact.name] };

  const aliasTarget = GUIDE_ALIASES[key];
  if (aliasTarget) {
    const g = byKey.get(gnorm(aliasTarget));
    if (g) return { id: g.id, how: "alias", candidates: [g.name] };
  }

  const st = gtokens(raw);
  const cands = guides.filter((g) => {
    const gt = gtokens(g.name);
    // "Isa" → "Isa Garrido", "Mauricio Real" → "Mauricio del Real"
    const sheetInDb = st.every((s) => gt.some((t) => tokEq(s, t)));
    // "Francini Ureña" → "Francini" (como mucho UNA palabra de más:
    // así "Fiona, por asignar" no casa con "Fiona")
    const dbInSheet = gt.every((t) => st.some((s) => tokEq(s, t))) &&
      st.length <= gt.length + 1;
    return sheetInDb || dbInSheet;
  });
  if (cands.length === 1) {
    return { id: cands[0].id, how: "fuzzy", candidates: [cands[0].name] };
  }
  if (cands.length > 1) {
    // ★ Desempate: la inicial suelta ("M.") casa con cualquiera que empiece
    // por esa letra. Gana quien comparte MÁS palabras completas con el Sheet
    // ("Beatriz M." → "Beatriz Martinez", no "Mari" ni "Mildred Mercado").
    const exactHits = (g: { name: string }) =>
      gtokens(g.name).filter((t) => st.includes(t)).length;
    const best = Math.max(...cands.map(exactHits));
    const top = best > 0 ? cands.filter((g) => exactHits(g) === best) : [];
    if (top.length === 1) {
      return { id: top[0].id, how: "fuzzy", candidates: [top[0].name] };
    }
    return { id: null, how: "ambiguous", candidates: cands.map((c) => c.name) };
  }
  return { id: null, how: "none", candidates: [] };
}

// ¿Parece un nombre de persona y no una nota ("Preguntar", "Claudia pone radios")?
export function plausibleGuideName(n: string): boolean {
  const g = gnorm(n);
  return g.length > 1 && g.length <= 40 && g.split(" ").length <= 4 &&
    !/\d/.test(g) &&
    !/\b(pregunt|radios?|asign|depend|quiza|pone|ponen)/.test(g);
}

// ─── CELDAS COMBINADAS: el valor solo vive en la celda de arriba ────────────
export interface MergeRange {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

export function fillMerges(
  rows: Cell[][],
  merges: MergeRange[],
  start: { row: number; colIdx: number },
): number {
  let filled = 0;
  for (const m of merges) {
    const ar = m.r0 - (start.row - 1);
    const ac = m.c0 - start.colIdx;
    const anchor = rows[ar]?.[ac];
    if (anchor == null || anchor === "") continue;
    for (let r = m.r0; r < m.r1; r++) {
      for (let c = m.c0; c < m.c1; c++) {
        if (r === m.r0 && c === m.c0) continue;
        const ri = r - (start.row - 1);
        const ci = c - start.colIdx;
        if (ri < 0 || ci < 0) continue;
        if (!rows[ri]) rows[ri] = [];
        const cur = rows[ri][ci];
        if (cur == null || cur === "") {
          for (let k = rows[ri].length; k < ci; k++) rows[ri][k] = "";
          rows[ri][ci] = anchor;
          filled++;
        }
      }
    }
  }
  return filled;
}

// ===== PURE:END =============================================================

// ─── ★ SHEETS ADMINISTRADOS: un perfil por Google Sheet ─────────────────────
// La edge distingue el Sheet por su spreadsheetId. Credenciales de Google,
// SUPABASE_*, SHEET_CREATE_ROWS, SHEET_STATUS_MARKS y SHEET_PHOTO_LINKS son
// compartidos. Lo que cambia por Sheet son los valores por defecto.
//  · brujas   = SYNC_SPREADSHEET_ID (como hasta ahora; es también el destino de
//               todo tour que no tenga sheet_source, o sea, todo lo anterior).
//  · bruselas = Bespoke Bruselas (Bruselas + Amberes + algunos de Brujas).
//               ID tomado de la URL del Sheet; SYNC_SPREADSHEET_ID_BRUSELAS
//               solo hace falta si algún día cambia.
export type SheetKey = "brujas" | "bruselas";
interface SheetProfile {
  key: SheetKey;
  spreadsheetId: string | null;
  defaultCity: string | null;
  defaultMeeting: string | null;
  keepLines: boolean;
  collectExtra: boolean; // guardar columnas sin equivalente en sheet_extra
  minDate: string | null; // el import ignora filas anteriores a esta fecha
}
const BRUSELAS_SHEET_ID = "1c5kifi4-DK8737zF70lUQFT3Ja2AHfLSWIzrrhbA4Hw";

const sheetProfiles = (): SheetProfile[] => [
  {
    key: "brujas",
    spreadsheetId: Deno.env.get("SYNC_SPREADSHEET_ID") ?? null,
    defaultCity: "Brugge",
    defaultMeeting: "Bargeplein",
    keepLines: false,
    collectExtra: false,
    minDate: null,
  },
  {
    key: "bruselas",
    spreadsheetId: Deno.env.get("SYNC_SPREADSHEET_ID_BRUSELAS") ||
      BRUSELAS_SHEET_ID,
    defaultCity: "Bruselas",
    defaultMeeting: null, // nunca inventar un punto de encuentro
    keepLines: true,
    collectExtra: true,
    // Las pestañas antiguas de Bruselas son copias del Sheet de ejemplo (traen
    // tours de Brujas): solo se importa desde noviembre de 2026.
    minDate: "2026-11-01",
  },
];
const profileById = (id: unknown): SheetProfile | null =>
  sheetProfiles().find((p) => p.spreadsheetId && p.spreadsheetId === id) ??
    null;
const profileByKey = (k: unknown): SheetProfile | null =>
  sheetProfiles().find((p) => p.key === k) ?? null;
// Sin sheet_source (todo lo anterior a Bruselas) => Brujas.
const profileForTour = (t: Record<string, unknown>): SheetProfile =>
  profileByKey(t.sheet_source) ?? profileByKey("brujas")!;

function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

const keyOf = (s: unknown): string =>
  String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");

const ALIAS_KIND: Record<string, string> = {
  tour_operators: "operator",
  providers: "provider",
  tour_leaders: "leader",
};

async function resolveOrCreateByName(
  supabase: ReturnType<typeof createClient>,
  table: string,
  nameColumn: string,
  names: (string | null)[],
  extraForInsert?: (name: string) => Record<string, unknown>,
  // dryRun: no crea nada; deja en wouldCreate los nombres que se crearían.
  dry?: { dryRun: boolean; wouldCreate: string[] },
): Promise<Map<string, string>> {
  const map = new Map<string, string>();

  const { data, error } = await supabase.from(table).select(
    `id, ${nameColumn}`,
  );
  if (error) throw new Error(`No pude leer '${table}': ${error.message}`);
  for (const row of (data ?? []) as Record<string, string>[]) {
    map.set(keyOf(row[nameColumn]), row.id);
  }

  const kind = ALIAS_KIND[table];
  if (kind) {
    const { data: al, error: alErr } = await supabase
      .from("directory_aliases").select("alias_key, target_id").eq(
        "kind",
        kind,
      );
    if (alErr) throw new Error(`No pude leer los alias: ${alErr.message}`);
    for (const a of (al ?? []) as { alias_key: string; target_id: string }[]) {
      if (!map.has(a.alias_key)) map.set(a.alias_key, a.target_id);
    }
  }

  const missing: string[] = [];
  const seenKeys = new Set<string>();
  for (const n of names) {
    if (!n) continue;
    const k = keyOf(n);
    if (!k || map.has(k) || seenKeys.has(k)) continue;
    seenKeys.add(k);
    missing.push(n);
  }

  if (missing.length && dry?.dryRun) {
    dry.wouldCreate.push(...missing);
  } else if (missing.length) {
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
    for (const row of (inserted ?? []) as Record<string, string>[]) {
      map.set(keyOf(row[nameColumn]), row.id);
    }
  }

  return map;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Nombre de la pestaña "Agenda <Mes>" a partir de una fecha ISO.
const MESES_TAB = [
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
// Hasta este mes (incluido) las pestañas no llevan año: "Agenda Octubre".
// Desde el siguiente llevan año: "Agenda Noviembre 2026".
const LEGACY_LAST_MONTH = "2026-10";

function tabNameForDate(dateISO: string): string {
  const year = dateISO.slice(0, 4);
  const month = parseInt(dateISO.slice(5, 7), 10) - 1;
  const base = `Agenda ${MESES_TAB[month]}`;
  return dateISO.slice(0, 7) <= LEGACY_LAST_MONTH
    ? `'${base}'`
    : `'${base} ${year}'`;
}
// "2026-10-03" -> número de serie de Sheets (días desde 1899-12-30)
const dateSerial = (iso: unknown): number | string => {
  const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(iso ?? "");
  return Math.round(
    (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000,
  );
};

// Caché del sheetId de cada pestaña.
const SHEET_ID_CACHE = new Map<string, number>();

// ─── LISTA DE GUÍAS PARA LOS DESPLEGABLES DEL SHEET ─────────────────────────
// (LEGADO) Pestaña auxiliar "Guías BD": copia de la tabla `guides`. Ya NO se
// usa: la lista oficial es la pestaña "Base_Guías Locales" del Sheet y el
// Apps Script mantiene la pestaña oculta "Lista Guías". Se deja la función por
// si hiciera falta, pero el webhook de `guides` y la acción sync_guide_list
// están desactivados (si no, pisarían la lista oficial).
const GUIDE_LIST_TAB = "Guías BD";
const GUIDE_LIST_MAX_ROWS = 500;
// Pestaña que usa el Apps Script para los desplegables (la crea él).
// Tiene que coincidir con GUIDE_LIST_TAB / GUIDE_LIST_MAX_ROWS del Apps Script.
const APPEND_GUIDE_TAB = "Lista Guías";

async function syncGuideList(
  supabase: ReturnType<typeof createClient>,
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
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;

  const metaRes = await fetch(`${base}?fields=sheets.properties.title`, {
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
    const addRes = await fetch(`${base}:batchUpdate`, {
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

  // Escribir primero la lista nueva (RAW) y limpiar DESPUÉS lo que sobre.
  const values = [
    ["Guías (se actualiza solo desde la base de datos, no editar)"],
    ...names.map((n) => [n]),
  ];
  const writeRange = encodeURIComponent(
    `'${GUIDE_LIST_TAB}'!A1:A${values.length}`,
  );
  const writeRes = await fetch(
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
    const clearRes = await fetch(`${base}/values/${clearRange}:clear`, {
      method: "POST",
      headers: authHeader,
    });
    if (!clearRes.ok) {
      throw new Error(`Error limpiando el resto: ${await clearRes.text()}`);
    }
  }

  return { count: names.length, tab: GUIDE_LIST_TAB, created };
}

// ─── GUÍAS ASIGNABLES POR FILA (desplegables del Sheet) ─────────────────────
// Misma regla que la webapp:
//  · El guía tiene que haber dado disponibilidad ese día (guide_availability).
//    FULL sirve para cualquier franja; AM solo para AM; PM solo para PM;
//    un tour NT acepta cualquier fila. Un "blocked" que aplique gana.
//  · No puede estar en OTRO tour no cancelado del mismo día y la MISMA franja.
// Solo se calculan filas con fecha >= fromDate (por defecto, hoy en Bruselas).
const BACKUPS_COUNT_AS_BUSY = true; // igual que en el adapter de la webapp

function todayInBrussels(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" })
    .format(new Date());
}

// Supabase devuelve máx. 1000 filas por petición: se pagina.
async function fetchAllPaged(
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

const normPeriod = (p: unknown): Period => parsePeriod(p) ?? "NT";

// Dos franjas chocan si son la misma, o si una es FULLDAY y la otra AM/PM.
// (NT solo choca con NT, como hasta ahora.)
const periodsOverlap = (a: Period, b: Period): boolean =>
  a === b ||
  (a === "FULLDAY" && (b === "AM" || b === "PM")) ||
  (b === "FULLDAY" && (a === "AM" || a === "PM"));

async function getAssignableGuidesForSheet(
  supabase: ReturnType<typeof createClient>,
  accessToken: string,
  spreadsheetId: string,
  sheetRange: string,
  fromDate?: string,
): Promise<{
  from: string;
  rows: { row: number; date: string; period: string; allowed: string[] }[];
}> {
  const from = fromDate ?? todayInBrussels();

  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${
      encodeURIComponent(sheetRange)
    }?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Error leyendo Sheet (${res.status}): ${await res.text()}`);
  }
  const sheetRows: Cell[][] = (await res.json()).values || [];
  if (sheetRows.length < 2) return { from, rows: [] };

  const parsed = parseAgenda(sheetRows);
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
          "service_id, date, period, status, guide_lead_id, backup_1_id, backup_2_id, backup_3_id",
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

  // Una fila de disponibilidad cuenta para un tour si: es FULL, el tour es NT,
  // es la misma franja, o el tour es FULLDAY y la fila es AM o PM.
  const appliesTo = (shift: string, period: Period) =>
    shift === "FULL" || period === "NT" || shift === period ||
    (period === "FULLDAY" && (shift === "AM" || shift === "PM"));

  const rows = targets.map(({ rec, row }) => {
    const period = normPeriod(
      rec.period ?? tourByServiceId.get(rec.service_id)?.period,
    );

    const okShifts = new Map<string, Set<string>>();
    const blocked = new Set<string>();
    for (const a of availByDate.get(rec.date) ?? []) {
      const shift = String(a.shift);
      if (!appliesTo(shift, period)) continue;
      if (a.status === "blocked") blocked.add(a.guide_id);
      else if (a.status === "available") {
        const s = okShifts.get(a.guide_id) ?? new Set<string>();
        s.add(shift);
        okShifts.set(a.guide_id, s);
      }
    }
    // FULLDAY exige cubrir el día entero: FULL, o AM y PM a la vez.
    const ok = new Set<string>();
    for (const [id, shifts] of okShifts) {
      if (
        period !== "FULLDAY" || shifts.has("FULL") || shifts.has("FULLDAY") ||
        (shifts.has("AM") && shifts.has("PM"))
      ) ok.add(id);
    }
    for (const id of blocked) ok.delete(id);

    const busy = new Set<string>();
    for (const t of toursByDate.get(rec.date) ?? []) {
      if (t.service_id === rec.service_id) continue;
      if (t.status === "Cancelado") continue;
      if (!periodsOverlap(normPeriod(t.period), period)) continue;
      const ids = [t.guide_lead_id];
      if (BACKUPS_COUNT_AS_BUSY) {
        ids.push(t.backup_1_id, t.backup_2_id, t.backup_3_id);
      }
      for (const id of ids) if (id) busy.add(id);
    }

    const allowed = [...ok]
      .filter((id) => !busy.has(id))
      .map((id) => nameById.get(id))
      .filter((n): n is string => !!n)
      .sort((x, y) => x.localeCompare(y, "es"));

    return { row, date: rec.date, period, allowed };
  });

  return { from, rows };
}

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

const isBlankCell = (v: unknown) => v == null || String(v).trim() === "";

// Celdas combinadas de una pestaña (para rellenar el valor en todas sus filas).
async function fetchMerges(
  accessToken: string,
  spreadsheetId: string,
  sheetRange: string,
): Promise<MergeRange[]> {
  const title = parseRangeStart(sheetRange).sheet
    .replace(/^'|'$/g, "").replace(/''/g, "'");
  const res = await gfetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties.title,merges)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    throw new Error(`Error leyendo celdas combinadas: ${await res.text()}`);
  }
  const sheet = ((await res.json()).sheets ?? []).find(
    (s: any) => s.properties?.title === title,
  );
  return (sheet?.merges ?? []).map((m: any) => ({
    r0: m.startRowIndex ?? 0,
    r1: m.endRowIndex ?? 0,
    c0: m.startColumnIndex ?? 0,
    c1: m.endColumnIndex ?? 0,
  }));
}

// ─── ★ ESTADOS: CASILLA (A) = FINALIZADO · TACHADO = CANCELADO ──────────────
// Interruptor: mientras SHEET_STATUS_MARKS no sea "true", nada de esto se
// aplica (ni al importar ni al escribir de vuelta).
const marksEnabled = () => Deno.env.get("SHEET_STATUS_MARKS") === "true";

// La API de values NO devuelve formato: hay que usar spreadsheets.get con
// includeGridData. Se mira la celda del ID y la de la Fecha de cada fila.
// Devuelve filas 1-based RELATIVAS al rango leído (mismo criterio que
// `row` en parseAgenda).
async function fetchStruckRows(
  accessToken: string,
  spreadsheetId: string,
  sheetRange: string,
  columns: number[],
  rowCount: number,
): Promise<Set<number>> {
  const start = parseRangeStart(sheetRange);
  const params = new URLSearchParams({
    includeGridData: "true",
    fields:
      "sheets.data(startRow,rowData.values.userEnteredFormat.textFormat.strikethrough)",
  });
  for (const col of columns) {
    if (col === -1) continue;
    const L = colLetter(start.colIdx + col);
    params.append(
      "ranges",
      `${start.sheet}!${L}${start.row}:${L}${start.row + rowCount - 1}`,
    );
  }
  const res = await gfetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?${params}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) throw new Error(`Error leyendo formato: ${await res.text()}`);

  const struck = new Set<number>();
  for (const block of (await res.json()).sheets?.[0]?.data ?? []) {
    const first = block.startRow ?? 0; // 0-based absoluto de la primera fila del bloque
    (block.rowData ?? []).forEach((rd: any, i: number) => {
      if (rd?.values?.[0]?.userEnteredFormat?.textFormat?.strikethrough) {
        struck.add(first + i + 1 - (start.row - 1));
      }
    });
  }
  return struck;
}

// ─── ★ FOTOS: ENLACES POR GUÍA EN "Foto Grupo" Y "Voucher" ──────────────────
// Interruptor: mientras SHEET_PHOTO_LINKS no sea "true", no se escribe nada.
const photoLinksEnabled = () => Deno.env.get("SHEET_PHOTO_LINKS") === "true";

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
  row: number, // 1-based absoluto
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

// Tachar / destachar una fila desde startCol hasta el final (se salta la
// columna A para que la casilla no se vea tachada).
const strikeRequest = (
  sheetId: number,
  row: number, // 1-based absoluto
  on: boolean,
  startCol = 1,
) => ({
  repeatCell: {
    range: {
      sheetId,
      startRowIndex: row - 1,
      endRowIndex: row,
      startColumnIndex: startCol,
    },
    cell: { userEnteredFormat: { textFormat: { strikethrough: on } } },
    fields: "userEnteredFormat.textFormat.strikethrough",
  },
});

// Un tour cuenta como finalizado si tiene estado Finalizado o completed_at
// (igual que la webapp); cancelado gana siempre.
const isCancelledRow = (t: Record<string, any>) =>
  t.status === CANCELLED_STATUS;
const isDoneRow = (t: Record<string, any>) =>
  !isCancelledRow(t) &&
  (t.status === COMPLETED_STATUS || t.completed_at != null);

// Añade al final de la pestaña de su mes los tours que todavía no tienen fila.
// Idempotente: se puede llamar varias veces con los mismos IDs sin duplicar.
// Por pestaña: 1 lectura + 1 re-lectura del ID + 1 escritura + 1 de formato.
async function appendToursToSheet(
  supabase: ReturnType<typeof createClient>,
  accessToken: string,
  spreadsheetId: string,
  serviceIds: string[],
): Promise<{
  created: number;
  existed: number;
  skippedInactive: string[];
  failed: { serviceId: string; reason: string }[];
  tabs: { tab: string; created: number; existed: number; firstRow?: number }[];
}> {
  const authHeader = { Authorization: `Bearer ${accessToken}` };
  const jsonHeaders = { ...authHeader, "Content-Type": "application/json" };
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;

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

  // 1) Tours de la base de datos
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
    if (t.status === "Inactivo") skippedInactive.push(String(t.service_id));
    else usable.push(t);
  }
  if (!usable.length) {
    return { created, existed, skippedInactive, failed, tabs: tabsOut };
  }

  // 2) Nombres de las tablas relacionadas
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

  // 3) Pestañas del Sheet (id y número de filas)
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

  // 4) Agrupar por pestaña (mes de la fecha del tour)
  const byTab = new Map<string, Record<string, any>[]>();
  for (const t of usable) {
    const tab = tabNameForDate(String(t.date)).replace(/^'|'$/g, "");
    byTab.set(tab, [...(byTab.get(tab) ?? []), t]);
  }

  for (const [tab, group] of byTab) {
    try {
      const info = tabInfo.get(tab);
      if (!info) throw new Error(`no existe la pestaña '${tab}' en el Sheet`);

      // Leer la pestaña
      const readRes = await gfetch(
        `${base}/values/${
          encodeURIComponent(`'${tab}'`)
        }?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
        { headers: authHeader },
      );
      if (!readRes.ok) {
        throw new Error(`error leyendo '${tab}': ${await readRes.text()}`);
      }
      const rows: Cell[][] = (await readRes.json()).values || [];
      let hIdx = rows.findIndex((r) =>
        r.some((x) => norm(x).includes("id servicio"))
      );
      if (hIdx === -1) hIdx = 0;
      const { c } = mapColumns(rows[hIdx] || []); // lanza si faltan cabeceras

      // ¿Qué tours ya tienen fila? (ID escrito, o ID generado de una fila SIN ID)
      const have = new Set<string>();
      rows.forEach((r, i) => {
        if (i <= hIdx) return;
        const v = clean(r?.[c.id])?.replace(/\s+/g, "");
        if (v) have.add(v);
      });
      try {
        for (const r of parseAgenda(rows).records) have.add(r.service_id);
      } catch {
        // sin filas interpretables
      }
      const toAdd = group.filter((t) => !have.has(String(t.service_id)));
      const alreadyThere = group.length - toAdd.length;
      existed += alreadyThere;
      if (!toAdd.length) {
        tabsOut.push({ tab, created: 0, existed: alreadyThere });
        continue;
      }
      const n = toAdd.length;

      // Primera fila libre: debajo de la última con datos reales desde la
      // columna del ID en adelante (la columna A de checkboxes no cuenta).
      const coreCols = [
        c.id,
        c.date,
        c.operator,
        c.type,
        c.leader,
        c.pax,
        c.provider,
      ]
        .filter((i) => i !== -1);
      let lastRow = hIdx + 1;
      rows.forEach((r, i) => {
        if (i > hIdx && coreCols.some((ci) => !isBlankCell(r?.[ci]))) {
          lastRow = i + 1;
        }
      });
      let startRow = lastRow + 1;

      // Re-leer justo antes de escribir: si alguien añadió filas entretanto,
      // se empieza después de ellas.
      const idL = colLetter(c.id);
      const chkRes = await gfetch(
        `${base}/values/${
          encodeURIComponent(
            `'${tab}'!${idL}${startRow}:${idL}${startRow + n + 50}`,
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

      // Ampliar la hoja si no caben las filas nuevas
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

      // Valores por columna (un rango vertical por columna: no se toca
      // ninguna columna que no sea nuestra: fórmulas, comisiones, etc.)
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

      // ★ Casilla de la columna A: marcada si el tour ya está finalizado
      // (con el interruptor apagado, siempre desmarcada como antes).
      if (c.done !== -1) {
        cols.set(
          c.done,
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
      setColIfAny(c.language, (t) => t.language ?? "");
      setColIfAny(c.lead, (t) => nm(guideNames, t.guide_lead_id));
      setColIfAny(c.backup1, (t) => nm(guideNames, t.backup_1_id));
      setColIfAny(c.backup2, (t) => nm(guideNames, t.backup_2_id));
      setColIfAny(c.backup3, (t) => nm(guideNames, t.backup_3_id));
      setColIfAny(c.arrival, (t) => t.arrival_time ?? "");
      setColIfAny(c.chargeGuide, (t) => t.charge_to_guide ?? "");
      setColIfAny(c.toInvoice, (t) => t.to_invoice ?? "");
      setColIfAny(c.localCommission, (t) => t.local_guide_commission ?? "");
      setColIfAny(c.noDirectPay, (t) => t.no_direct_payment ?? "");
      setColIfAny(c.visit, (t) => t.visita_o_tour ?? "");
      setColIfAny(c.lunch, (t) => t.almuerzo ?? "");
      setColIfAny(c.dinner, (t) => t.cena ?? "");
      setColIfAny(c.transport, (t) => t.transporte ?? "");
      setColIfAny(c.transportContact, (t) => t.contacto_transporte ?? "");
      // "Comisión Gestión" no se escribe (en otras pestañas es una fórmula).
      setCol(c.lastEdit, (t) => t.updated_at ?? new Date().toISOString());

      const data = [...cols.entries()].map(([colIdx, vals]) => ({
        range: `'${tab}'!${colLetter(colIdx)}${startRow}:${colLetter(colIdx)}${
          startRow + n - 1
        }`,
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

      // Formato: se copia de la última fila con datos (una vez para las N filas)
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
        // tachado de cada fila nueva según SU estado.
        if (marksEnabled() && c.done !== -1) {
          toAdd.forEach((t, k) =>
            requests.push(
              strikeRequest(
                info.sheetId,
                startRow + k,
                isCancelledRow(t),
                c.done + 1,
              ),
            )
          );
        }
        // Casilla nativa en la columna A
        if (c.done !== -1) {
          requests.push({
            setDataValidation: {
              range: rng(startRow, startRow + n - 1, 0, 1),
              rule: { condition: { type: "BOOLEAN" }, strict: true },
            },
          });
        }

        // Desplegable de guías en Guía Lead / Back Up 1-3, leyendo de la
        // pestaña "Lista Guías" (la crea y mantiene el Apps Script). No
        // estricto, igual que GUIDE_STRICT = false del Apps Script.
        if (tabInfo.has(APPEND_GUIDE_TAB)) {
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
                        `='${APPEND_GUIDE_TAB}'!$A$2:$A$${GUIDE_LIST_MAX_ROWS}`,
                    }],
                  },
                  showCustomUi: true,
                  strict: false,
                },
              },
            });
          }
        } else {
          console.warn(
            `'${tab}': no existe la pestaña '${APPEND_GUIDE_TAB}', filas sin desplegable de guías (ejecuta setupGuideDropdowns en el Apps Script)`,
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
        if (requests.length) {
          const fRes = await gfetch(`${base}:batchUpdate`, {
            method: "POST",
            headers: jsonHeaders,
            body: JSON.stringify({ requests }),
          });
          if (!fRes.ok) console.warn(`formato de '${tab}':`, await fRes.text());
        }
      } catch (e) {
        // Las filas ya están escritas: un fallo de formato no es fatal.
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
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
    const { access_token: accessToken } = await auth.authorize();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json();

    if (body.action === "append_tours") {
      if (Deno.env.get("SHEET_CREATE_ROWS") !== "true") {
        return json({
          success: true,
          skipped: true,
          reason: "SHEET_CREATE_ROWS no es 'true'",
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

      // ★ A qué Sheet va cada tour: su sheet_source; si no tiene, el `sheet`
      // que mande quien llama ("brujas" | "bruselas"); si tampoco, Brujas.
      // Si el tour no tenía sheet_source y llega `sheet`, se le fija ya para que
      // el push BD → Sheet posterior lo encuentre en el Sheet correcto.
      const forced = profileByKey(body.sheet);
      const sourceById = new Map<string, string | null>();
      for (const batch of chunkArray([...new Set(ids)], 100)) {
        const { data, error } = await supabase
          .from("tours").select("service_id, sheet_source")
          .in("service_id", batch);
        if (error) throw new Error(`No pude leer 'tours': ${error.message}`);
        for (const t of (data ?? []) as Record<string, any>[]) {
          sourceById.set(String(t.service_id), t.sheet_source ?? null);
        }
      }
      const groups = new Map<SheetKey, string[]>();
      const toStamp: string[] = [];
      for (const id of new Set(ids)) {
        const own = sourceById.get(id) ?? null;
        const prof = profileByKey(own) ?? forced ?? profileByKey("brujas")!;
        if (!own && forced && sourceById.has(id)) toStamp.push(id);
        groups.set(prof.key, [...(groups.get(prof.key) ?? []), id]);
      }
      for (const batch of chunkArray(toStamp, 100)) {
        const { error } = await supabase.from("tours")
          .update({ sheet_source: forced!.key }).in("service_id", batch);
        if (error) {
          throw new Error(`No pude fijar sheet_source: ${error.message}`);
        }
      }

      const total = {
        created: 0,
        existed: 0,
        skippedInactive: [] as string[],
        failed: [] as { serviceId: string; reason: string }[],
        tabs: [] as Record<string, unknown>[],
      };
      for (const [key, group] of groups) {
        const prof = profileByKey(key)!;
        if (!prof.spreadsheetId) {
          for (const id of group) {
            total.failed.push({
              serviceId: id,
              reason: `no hay spreadsheetId configurado para '${key}'`,
            });
          }
          continue;
        }
        const r = await appendToursToSheet(
          supabase,
          accessToken,
          prof.spreadsheetId,
          group,
        );
        total.created += r.created;
        total.existed += r.existed;
        total.skippedInactive.push(...r.skippedInactive);
        total.failed.push(...r.failed);
        total.tabs.push(...r.tabs.map((t) => ({ sheet: key, ...t })));
      }
      return json({ success: total.failed.length === 0, ...total });
    }

    // ────────────────────────────────────────────────────────────────────
    // WEBHOOK DE `guides`: desactivado; la lista oficial vive en el Sheet.
    // ────────────────────────────────────────────────────────────────────
    if (
      body.table === "guides" &&
      (body.type === "INSERT" || body.type === "UPDATE" ||
        body.type === "DELETE")
    ) {
      return json({
        success: true,
        skipped: true,
        reason: "la lista oficial es la del Sheet",
      });
    }

    // ────────────────────────────────────────────────────────────────────
    // PUSH BD → SHEET: lo que llama el Database Webhook de Supabase.
    // Los INSERT no escriben (las filas nuevas las crea append_tours).
    // ★ Ahora también escribe la casilla (Finalizado) y el tachado (Cancelado).
    // ────────────────────────────────────────────────────────────────────
    if (
      (body.type === "UPDATE" || body.type === "INSERT") &&
      body.table === "tours" && body.record
    ) {
      const record = body.record as Record<string, unknown>;
      const serviceId = record.service_id as string | null;
      // ★ El Sheet de este tour: su sheet_source (sin valor => Brujas).
      const profile = profileForTour(record);
      const spreadsheetId = profile.spreadsheetId;

      if (record.provider_id) {
        const { data: pv } = await supabase.from("providers")
          .select("name").eq("id", record.provider_id).maybeSingle();
        if (pv && ["visolume", "visolumen"].includes(norm(pv.name))) {
          return json({
            success: true,
            skipped: true,
            reason: "tour de Visolume",
          });
        }
      }

      if (!serviceId || !spreadsheetId) {
        return json({
          success: true,
          skipped: true,
          reason: "sin service_id o sin spreadsheetId configurado",
        });
      }

      if (body.type === "INSERT") {
        return json({
          success: true,
          skipped: true,
          reason:
            "los INSERT no escriben en el Sheet: las filas nuevas las crea append_tours",
        });
      }

      const sheetRange = tabNameForDate(record.date as string);
      const sheetNameOnly = sheetRange.replace(/^'|'$/g, "");
      const authHeader = { Authorization: `Bearer ${accessToken}` };

      const readUrl =
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${
          encodeURIComponent(sheetRange)
        }?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`;
      const readRes = await fetch(readUrl, { headers: authHeader });
      if (!readRes.ok) {
        const errText = await readRes.text();
        if (readRes.status === 400 && /unable to parse range/i.test(errText)) {
          return json({
            success: true,
            skipped: true,
            reason: `no existe la pestaña ${sheetRange}`,
          });
        }
        throw new Error(`Error leyendo Sheet: ${errText}`);
      }
      const rows: Cell[][] = (await readRes.json()).values || [];

      let hIdx = rows.findIndex((r) =>
        r.some((c) => norm(c).includes("id servicio"))
      );
      if (hIdx === -1) hIdx = 0;

      let c: ColumnMap;
      try {
        c = mapColumns(rows[hIdx] || []).c;
      } catch {
        return json({
          success: true,
          skipped: true,
          reason: `la pestaña ${sheetRange} no tiene las cabeceras esperadas`,
        });
      }

      // ── ¿En qué fila está este tour? ─────────────────────────────────
      let rowIdx = rows.findIndex((r, i) =>
        i > hIdx && clean(r[c.id])?.replace(/\s+/g, "") === serviceId
      );
      let fillIdCell = false; // la fila existe pero todavía sin el ID escrito
      const isNewRow = false; // los INSERT no llegan aquí
      let excelRow = 0; // 1-based para A1 notation

      // El import del Sheet crea tours de filas "SIN ID" con un ID generado
      // (TM-...) y lo escribe de vuelta DESPUÉS. Si este webhook llega antes,
      // la fila existe pero sin ID: se reconoce con el mismo cálculo del import.
      if (rowIdx === -1) {
        try {
          const p = parseAgenda(rows);
          const k = p.records.findIndex((r) => r.service_id === serviceId);
          if (k !== -1 && p.meta[k].generated) {
            rowIdx = p.meta[k].row - 1;
            fillIdCell = true;
          }
        } catch {
          // sin filas interpretables
        }
      }

      // ── Utilidades para formato (fecha y tachado) ────────────────────
      const warnings: string[] = [];
      const sheetsBase =
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;
      const getSheetId = async (): Promise<number> => {
        const key = `${spreadsheetId}|${sheetNameOnly}`;
        const hit = SHEET_ID_CACHE.get(key);
        if (hit !== undefined) return hit;
        const r = await fetch(
          `${sheetsBase}?fields=sheets.properties(sheetId,title)`,
          { headers: authHeader },
        );
        if (!r.ok) throw new Error(`Error leyendo pestañas: ${await r.text()}`);
        const found = ((await r.json()).sheets ?? []).find(
          (s: { properties: { title: string } }) =>
            s.properties.title === sheetNameOnly,
        );
        if (!found) throw new Error(`No encontré la pestaña ${sheetNameOnly}`);
        SHEET_ID_CACHE.set(key, found.properties.sheetId as number);
        return found.properties.sheetId as number;
      };
      const sheetsBatch = async (requests: unknown[], what: string) => {
        const r = await fetch(`${sheetsBase}:batchUpdate`, {
          method: "POST",
          headers: { ...authHeader, "Content-Type": "application/json" },
          body: JSON.stringify({ requests }),
        });
        if (!r.ok) {
          SHEET_ID_CACHE.delete(`${spreadsheetId}|${sheetNameOnly}`);
          throw new Error(`Error ${what}: ${await r.text()}`);
        }
      };
      const dateFormatRequest = (sheetId: number, row: number) => ({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: row - 1,
            endRowIndex: row,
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

      if (rowIdx === -1) {
        return json({
          success: true,
          skipped: true,
          reason: `service_id ${serviceId} no encontrado en ${sheetRange}`,
        });
      }
      excelRow = rowIdx + 1;

      // Comprobación anti-bucle / anti-conflicto: solo escribir si la BD es
      // claramente más nueva que la última edición humana de esa fila.
      const sheetLastEdit = c.lastEdit !== -1
        ? parseDateTime(rows[rowIdx][c.lastEdit])
        : null;
      const dbUpdatedAt = record.updated_at as string | null;
      if (sheetLastEdit && dbUpdatedAt) {
        const diff = new Date(dbUpdatedAt).getTime() -
          new Date(sheetLastEdit).getTime();
        if (diff < CONFLICT_TOLERANCE_MS) {
          return json({
            success: true,
            skipped: true,
            reason: "Sheet igual o más reciente, no se pisa",
          });
        }
      }

      // Resolver nombres para las columnas relacionales del Sheet
      const ids = {
        guide_lead_id: record.guide_lead_id as string | null,
        backup_1_id: record.backup_1_id as string | null,
        backup_2_id: record.backup_2_id as string | null,
        backup_3_id: record.backup_3_id as string | null,
        tour_operator_id: record.tour_operator_id as string | null,
        provider_id: record.provider_id as string | null,
        tour_leader_id: record.tour_leader_id as string | null,
      };
      const guideIds = [
        ids.guide_lead_id,
        ids.backup_1_id,
        ids.backup_2_id,
        ids.backup_3_id,
      ].filter(Boolean) as string[];
      const [
        { data: guideRows },
        { data: opRows },
        { data: provRows },
        { data: leaderRows },
      ] = await Promise.all([
        guideIds.length
          ? supabase.from("guides").select("id, name").in("id", guideIds)
          : Promise.resolve({ data: [] as { id: string; name: string }[] }),
        ids.tour_operator_id
          ? supabase.from("tour_operators").select("id, name").eq(
            "id",
            ids.tour_operator_id,
          )
          : Promise.resolve({ data: [] as { id: string; name: string }[] }),
        ids.provider_id
          ? supabase.from("providers").select("id, name").eq(
            "id",
            ids.provider_id,
          )
          : Promise.resolve({ data: [] as { id: string; name: string }[] }),
        ids.tour_leader_id
          ? supabase.from("tour_leaders").select("id, name").eq(
            "id",
            ids.tour_leader_id,
          )
          : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      ]);
      const nameOf = (
        rows: { id: string; name: string }[] | null,
        id: string | null,
      ) => id ? rows?.find((r) => r.id === id)?.name ?? null : null;

      const writes: { range: string; values: unknown[][] }[] = [];
      const put = (colIdx: number, value: unknown) => {
        if (colIdx === -1) return;
        writes.push({
          range: `'${sheetNameOnly}'!${colLetter(colIdx)}${excelRow}`,
          values: [[value ?? ""]],
        });
      };
      const { data: allGuides } = await supabase.from("guides").select(
        "id, name",
      );
      const putGuide = (colIdx: number, id: string | null) => {
        if (colIdx === -1) return;
        const current = rows[rowIdx]?.[colIdx];
        if (!isBlankCell(current)) {
          const m = matchGuide(
            current,
            (allGuides ?? []) as { id: string; name: string }[],
          );
          if (id && m.id === id) return; // conserva exactamente el texto que escribió la coordinadora
          // ★ La BD no tiene guía pero la celda trae un nombre que la BD no
          // conoce: NO se vacía (antes se borraba el nombre del Sheet).
          if (!id && !m.id) return;
        }
        put(colIdx, nameOf(guideRows, id));
      };

      // ★ Texto largo (Notas / encuentro): si el Sheet ya dice lo mismo salvo
      // espacios y saltos de línea, NO se reescribe la celda (si no, el eco de
      // la BD aplanaría el formato que puso el admin). Solo en perfiles
      // keepLines (Bruselas); Brujas se comporta exactamente como antes.
      const putText = (colIdx: number, value: unknown) => {
        if (colIdx === -1) return;
        if (profile.keepLines) {
          const cur = rows[rowIdx]?.[colIdx];
          if (!isBlankCell(cur) && cleanLines(cur) === cleanLines(value)) {
            return;
          }
        }
        put(colIdx, value);
      };

      // Si la fila existía sin ID escrito (ID generado por el import), se
      // completa ahora.
      if (fillIdCell) put(c.id, serviceId);

      put(c.date, dateSerial(record.date));
      put(
        c.start,
        record.start_time ? String(record.start_time).slice(0, 5) : "",
      );
      put(c.end, record.end_time ? String(record.end_time).slice(0, 5) : "");
      put(c.type, record.tour_type);
      put(c.operator, nameOf(opRows, ids.tour_operator_id));
      put(c.leader, nameOf(leaderRows, ids.tour_leader_id));
      put(c.phone, record.tour_leader_phone);
      put(c.provider, nameOf(provRows, ids.provider_id));
      put(c.city, record.city);
      put(c.pax, record.pax);
      putGuide(c.lead, ids.guide_lead_id);
      putGuide(c.backup1, ids.backup_1_id);
      putGuide(c.backup2, ids.backup_2_id);
      putGuide(c.backup3, ids.backup_3_id);
      putText(c.meeting, record.meeting_point);
      put(c.status, record.status);
      putText(c.notes, record.notes);
      put(c.period, record.period);

      // ★ Casilla de la columna A: marcada si Finalizado (o completed_at);
      // desmarcada si no (también al cancelar).
      const cancelled = isCancelledRow(record);
      const marks = marksEnabled() && c.done !== -1;
      if (marks) put(c.done, isDoneRow(record));

      // Las columnas económicas NO se vacían si la BD está en null.
      const putIfSet = (colIdx: number, value: unknown) => {
        if (value !== null && value !== undefined && value !== "") {
          put(colIdx, value);
        }
      };
      // ★ Idioma: no se vacía si la BD está en null (tours anteriores a la
      // columna `language`: el Sheet ya tiene su idioma y no hay que borrarlo).
      putIfSet(c.language, record.language);
      putIfSet(c.arrival, record.arrival_time);
      putIfSet(c.chargeGuide, record.charge_to_guide);
      putIfSet(c.toInvoice, record.to_invoice);
      putIfSet(c.localCommission, record.local_guide_commission);
      putIfSet(c.noDirectPay, record.no_direct_payment);
      // ★ Visita / Almuerzo / Cena: no se vacían si la BD está en null, y no se
      // reescriben si el texto es el mismo salvo espacios (putText).
      if (!isBlankCell(record.visita_o_tour)) {
        putText(c.visit, record.visita_o_tour);
      }
      if (!isBlankCell(record.almuerzo)) putText(c.lunch, record.almuerzo);
      if (!isBlankCell(record.cena)) putText(c.dinner, record.cena);
      if (!isBlankCell(record.transporte)) {
        putText(c.transport, record.transporte);
      }
      if (!isBlankCell(record.contacto_transporte)) {
        putText(c.transportContact, record.contacto_transporte);
      }
      // "Comisión Gestión" NO se escribe de vuelta (en pestañas anteriores era
      // una fórmula).

      // ÚltimaEdición como texto ISO-UTC.
      if (c.lastEdit !== -1) {
        put(c.lastEdit, dbUpdatedAt ?? new Date().toISOString());
      }

      if (writes.length) {
        const wb = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
          {
            method: "POST",
            headers: { ...authHeader, "Content-Type": "application/json" },
            body: JSON.stringify({ valueInputOption: "RAW", data: writes }),
          },
        );
        if (!wb.ok) {
          throw new Error(`Error escribiendo en Sheet: ${await wb.text()}`);
        }
      }

      // ★ Fotos: solo si el tour está finalizado (el botón "Finalizar tour" es lo
      // que las manda al Sheet). Orden: titular, back-ups, y al final quien subió
      // pero ya no está asignado. Si no hay fotos, la celda no se toca.
      const entriesFor = (raw: unknown) => {
        const map = photoMap(raw);
        const order = [
          ids.guide_lead_id,
          ids.backup_1_id,
          ids.backup_2_id,
          ids.backup_3_id,
          ...Object.keys(map),
        ].filter((x): x is string => !!x && !!map[x]);
        return [...new Set(order)].map((gid) => ({
          name: (allGuides ?? []).find((g) => g.id === gid)?.name ?? "Guía",
          urls: map[gid],
        }));
      };

      const photoCells = photoLinksEnabled() && isDoneRow(record)
        ? [
          {
            col: c.groupPhoto,
            cell: buildLinkedCell(entriesFor(record.pax_photo_url)),
          },
          {
            col: c.voucher,
            cell: buildLinkedCell(entriesFor(record.voucher_photo_url)),
          },
        ].filter((x) => x.col !== -1 && x.cell !== null)
        : [];

      // Formato de fecha + ★ tachado + ★ enlaces de fotos. Una sola llamada.
      // No es fatal si falla.
      if (c.date !== -1 || marks || photoCells.length) {
        try {
          const sid = await getSheetId();
          const reqs: unknown[] = [];
          if (c.date !== -1) reqs.push(dateFormatRequest(sid, excelRow));
          if (marks) {
            reqs.push(strikeRequest(sid, excelRow, cancelled, c.done + 1));
          }
          for (const p of photoCells) {
            reqs.push(linkedCellRequest(sid, excelRow, p.col, p.cell!));
          }
          await sheetsBatch(reqs, "dando formato (fecha/tachado/fotos)");
        } catch (e) {
          warnings.push(e instanceof Error ? e.message : String(e));
        }
      }

      return json({
        success: true,
        written: writes.length,
        sheet: sheetRange,
        row: excelRow,
        created: isNewRow,
        warnings,
      });
    }

    const { action, spreadsheetId, range, values, dryRun } = body;
    if (!spreadsheetId) {
      throw new Error("Se requiere 'spreadsheetId' en la petición.");
    }

    // ---------------- LISTA DE GUÍAS PARA LOS DESPLEGABLES ----------------
    if (action === "sync_guide_list") {
      return json({
        success: true,
        skipped: true,
        reason: "la lista oficial es la del Sheet",
      });
    }

    // ---------------- LEER ----------------
    if (action === "read") {
      const url =
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${
          encodeURIComponent(range || "A1:Z1000")
        }`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) {
        throw new Error(`Error Google Sheets API: ${await response.text()}`);
      }
      const data = await response.json();
      return json({ success: true, values: data.values || [] });
    }

    // ---------------- ESCRIBIR ----------------
    if (action === "write") {
      if (!range || !values) {
        throw new Error("Se requieren 'range' y 'values'.");
      }
      const url =
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${
          encodeURIComponent(range)
        }?valueInputOption=USER_ENTERED`;
      const response = await fetch(url, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ values }),
      });
      if (!response.ok) {
        throw new Error(
          `Error escribiendo en Google Sheets: ${await response.text()}`,
        );
      }
      const data = await response.json();
      return json({ success: true, updatedCells: data.updatedCells });
    }

    // ---------------- IMPORTAR TOURS ----------------
    if (action === "import_tours") {
      const sheetRange = range || "'Agenda Septiembre'";
      const url =
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${
          encodeURIComponent(sheetRange)
        }?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) {
        throw new Error(
          `Error leyendo Sheets (${response.status}): ${await response.text()}`,
        );
      }

      const rows: Cell[][] = (await response.json()).values || [];
      // ★ Perfil del Sheet que se está importando (por spreadsheetId). Un id
      // desconocido se trata como siempre (valores por defecto de Brujas, sin
      // sheet_source).
      const profile = profileById(spreadsheetId);
      const parseOpts: ParseOptions = profile
        ? {
          defaultCity: profile.defaultCity,
          defaultMeeting: profile.defaultMeeting,
          keepLines: profile.keepLines,
          collectExtra: profile.collectExtra,
        }
        : {};
      try {
        const merges = await fetchMerges(
          accessToken,
          spreadsheetId,
          sheetRange,
        );
        fillMerges(rows, merges, parseRangeStart(sheetRange));
      } catch (e) {
        console.warn("no pude leer las celdas combinadas:", e);
      }
      if (rows.length < 2) {
        return json({
          success: true,
          importedCount: 0,
          message: "Sin filas de datos.",
        });
      }

      // ★ Casilla (A) y tachado: solo si el interruptor está activo y la
      // pestaña tiene la columna A. Si no se puede leer el formato, NO se
      // aplican marcas en este import (evita revertir estados por error).
      let parsed = parseAgenda(rows, parseOpts);
      let marksOn = marksEnabled() && parsed.cols.done !== -1;
      if (marksOn) {
        try {
          const struckRows = await fetchStruckRows(
            accessToken,
            spreadsheetId,
            sheetRange,
            [parsed.cols.id, parsed.cols.date],
            rows.length,
          );
          parsed = parseAgenda(rows, { ...parseOpts, struckRows });
        } catch (e) {
          console.warn("marcas desactivadas en este import:", e);
          marksOn = false;
        }
      }

      // ★ Filas anteriores a la fecha mínima del perfil: se descartan sin ruido.
      let skippedBeforeMinDate = 0;
      if (profile?.minDate) {
        for (let i = parsed.records.length - 1; i >= 0; i--) {
          if (parsed.records[i].date < profile.minDate) {
            parsed.records.splice(i, 1);
            parsed.refs.splice(i, 1);
            parsed.meta.splice(i, 1);
            skippedBeforeMinDate++;
          }
        }
      }

      const isVis = (n: string | null) =>
        ["visolume", "visolumen"].includes(norm(n));
      for (let i = parsed.records.length - 1; i >= 0; i--) {
        if (isVis(parsed.refs[i].provider_id)) {
          parsed.skipped.push({
            row: parsed.meta[i].row,
            id: parsed.records[i].service_id,
            reason: "Proveedor Visolume: se gestiona en su propio Sheet",
          });
          parsed.records.splice(i, 1);
          parsed.refs.splice(i, 1);
          parsed.meta.splice(i, 1);
        }
      }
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

      const unmatched = new Set<string>();

      const { data: guideRows, error: guideErr } = await supabase.from("guides")
        .select("id, name");
      if (guideErr) {
        throw new Error(`No pude leer 'guides': ${guideErr.message}`);
      }
      const guideList = [
        ...((guideRows ?? []) as { id: string; name: string }[]),
      ];

      // Recoger nombres distintos de guía que aparecen en el Sheet.
      const sheetGuideNames = new Map<string, string>();
      for (const r of refs) {
        for (
          const n of [
            r.guide_lead_id,
            r.backup_1_id,
            r.backup_2_id,
            r.backup_3_id,
          ]
        ) {
          if (n && !sheetGuideNames.has(gnorm(n))) {
            sheetGuideNames.set(gnorm(n), n);
          }
        }
      }
      const wouldCreateGuides: string[] = [];
      const guideDoubts: { name: string; how: string; candidates: string[] }[] =
        [];
      for (const name of sheetGuideNames.values()) {
        const m = matchGuide(name, guideList);
        if (m.how === "none") {
          if (plausibleGuideName(name)) wouldCreateGuides.push(clean(name)!);
          else {guideDoubts.push({
              name,
              how: "no parece un nombre",
              candidates: [],
            });}
        } else if (m.how === "ambiguous") {
          guideDoubts.push({
            name,
            how: "ambiguous",
            candidates: m.candidates,
          });
        }
      }

      // Crear guías nuevas solo con autorización expresa y nunca durante dryRun.
      const createdGuides: string[] = [];
      if (
        body.createMissingGuides === true && !dryRun && wouldCreateGuides.length
      ) {
        const rowsNew = wouldCreateGuides.map((name) => ({
          id: crypto.randomUUID(),
          name,
        }));
        const { error: gErr } = await supabase.from("guides").insert(rowsNew);
        if (gErr) throw new Error(`No pude crear guías: ${gErr.message}`);
        guideList.push(...rowsNew);
        createdGuides.push(...wouldCreateGuides);
      }

      const pairedGuides = new Set<string>();
      const resolveGuide = (
        name: string | null,
        label: string,
      ): string | null => {
        if (!name) return null;
        const m = matchGuide(name, guideList);
        if (m.id) {
          if (m.how === "alias" || m.how === "fuzzy") {
            pairedGuides.add(`${name} → ${m.candidates[0]}`);
          }
          return m.id;
        }
        unmatched.add(`${label}: ${name}`);
        return null;
      };

      const leaderPhoneByName = new Map<string, string>();
      refs.forEach((r, i) => {
        const name = r.tour_leader_id;
        const phone = records[i].tour_leader_phone;
        if (name && phone && !leaderPhoneByName.has(norm(name))) {
          leaderPhoneByName.set(norm(name), phone);
        }
      });

      // ★ En dryRun NO se crea nada en el directorio (antes sí se creaban
      // operadores / proveedores / acompañantes incluso en el ensayo).
      const wouldCreateDirectory = {
        operators: [] as string[],
        providers: [] as string[],
        leaders: [] as string[],
      };
      const operatorMap = await resolveOrCreateByName(
        supabase,
        "tour_operators",
        "name",
        refs.map((r) => r.tour_operator_id),
        undefined,
        { dryRun: !!dryRun, wouldCreate: wouldCreateDirectory.operators },
      );
      const providerMap = await resolveOrCreateByName(
        supabase,
        "providers",
        "name",
        refs.map((r) => r.provider_id),
        undefined,
        { dryRun: !!dryRun, wouldCreate: wouldCreateDirectory.providers },
      );
      const leaderMap = await resolveOrCreateByName(
        supabase,
        "tour_leaders",
        "name",
        refs.map((r) => r.tour_leader_id),
        (name) => ({ phone: leaderPhoneByName.get(norm(name)) ?? null }),
        { dryRun: !!dryRun, wouldCreate: wouldCreateDirectory.leaders },
      );

      records.forEach((rec, i) => {
        const r = refs[i];

        rec.guide_lead_id = resolveGuide(r.guide_lead_id, "guide_lead_id");
        rec.backup_1_id = resolveGuide(r.backup_1_id, "backup_1_id");
        rec.backup_2_id = resolveGuide(r.backup_2_id, "backup_2_id");
        // En pestañas antiguas sin Back Up 3 no se toca ese campo.
        if (parsed.columns.backup3) {
          rec.backup_3_id = resolveGuide(r.backup_3_id, "backup_3_id");
        }

        const opName = r.tour_operator_id;
        rec.tour_operator_id = opName
          ? operatorMap.get(keyOf(opName)) ?? null
          : null;

        const provName = r.provider_id;
        rec.provider_id = provName
          ? providerMap.get(keyOf(provName)) ?? null
          : null;

        const leaderName = r.tour_leader_id;
        rec.tour_leader_id = leaderName
          ? leaderMap.get(keyOf(leaderName)) ?? null
          : null;
      });

      // ── Filtrar filas que realmente cambiaron (contenido, no reloj) ──────
      // Se compara el contenido real, campo a campo, contra lo que ya hay en
      // la BD. El eco de nuestro propio push-back (BD → Sheet) escribe los
      // mismos valores que ya están en la BD, así que se detecta como "sin
      // cambios" sin necesitar ningún margen de tiempo. Y cada import lee el
      // estado COMPLETO de la fila, así que editar varios campos seguidos no
      // pierde ninguno.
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
        "language",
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
        "visita_o_tour",
        "almuerzo",
        "cena",
        "transporte",
        "contacto_transporte",
      ] as const;

      const normCompare = (v: unknown): unknown => (v === undefined ? null : v);

      // Si el registro del Sheet NO trae un campo (porque esa pestaña no tiene
      // la columna), se ignora en la comparación.
      const stableJson = (v: unknown): string =>
        JSON.stringify(
          Object.fromEntries(
            Object.entries((v ?? {}) as Record<string, unknown>)
              .sort(([x], [y]) => x.localeCompare(y)),
          ),
        );
      const recordsEqual = (
        a: Record<string, unknown>,
        b: Record<string, unknown>,
      ): boolean =>
        COMPARE_FIELDS.every((field) =>
          a[field] === undefined
            ? true
            : normCompare(a[field]) === normCompare(b[field])
        ) &&
        (a.sheet_extra === undefined ||
          stableJson(a.sheet_extra) === stableJson(b.sheet_extra));

      const serviceIds = records.map((r) => r.service_id);
      // ★ completed_at se lee para conservarlo / ponerlo / quitarlo
      const existingRows: Record<string, unknown>[] = [];
      for (const batch of chunkArray(serviceIds, 100)) {
        const { data, error: existErr } = await supabase
          .from("tours")
          .select(
            `service_id, updated_at, completed_at, sheet_source, sheet_extra, ${
              COMPARE_FIELDS.join(", ")
            }`,
          )
          .in("service_id", batch);
        if (existErr) {
          throw new Error(
            `No pude comprobar tours existentes: ${existErr.message}`,
          );
        }
        existingRows.push(...((data ?? []) as Record<string, unknown>[]));
      }

      const existingByServiceId = new Map<string, Record<string, unknown>>();
      for (const row of existingRows) {
        existingByServiceId.set(row.service_id as string, row);
      }

      // ★ PROTECCIÓN DE GUÍAS: si el Sheet trae un nombre que NO se pudo
      // resolver (guía que no está en la BD, ambiguo, una nota...), NO se pisa
      // el guía que ya tiene la BD con null. Se avisa en el informe.
      const keptGuides: {
        row: number;
        serviceId: string;
        slot: string;
        rawName: string;
      }[] = [];
      const PROTECTED_SLOTS = [
        "guide_lead_id",
        "backup_1_id",
        "backup_2_id",
        "backup_3_id",
      ] as const;
      records.forEach((rec, i) => {
        const ex = existingByServiceId.get(rec.service_id);
        if (!ex) return;
        for (const k of PROTECTED_SLOTS) {
          const raw = refs[i][k];
          if (raw && !rec[k] && ex[k]) {
            rec[k] = ex[k];
            keptGuides.push({
              row: meta[i].row,
              serviceId: rec.service_id,
              slot: k,
              rawName: raw,
            });
          }
        }
      });

      // Periodo vacío: conservar el de la BD o usar NT en tours nuevos.
      records.forEach((rec) => {
        if (!rec.period) {
          const ex = existingByServiceId.get(rec.service_id);
          rec.period =
            (PERIODS as readonly string[]).includes(String(ex?.period))
              ? String(ex!.period)
              : "NT";
        }
      });

      // Un tour futuro no puede estar finalizado: ignorar esa casilla.
      const futureChecksIgnored: { row: number; serviceId: string }[] = [];
      if (marksOn) {
        const today = todayInBrussels();
        records.forEach((rec, i) => {
          if (meta[i].done === true && rec.date > today) {
            meta[i].done = false;
            futureChecksIgnored.push({
              row: meta[i].row,
              serviceId: rec.service_id,
            });
          }
        });
      }

      // ★ Estado final = texto de Estado + casilla (A) + tachado.
      // completed_at se fija en TODOS los registros del lote (mismas claves
      // en todo el upsert masivo).
      if (marksOn) {
        records.forEach((rec, i) => {
          const ex = existingByServiceId.get(rec.service_id);
          rec.status = resolveStatus(
            rec.status,
            meta[i].struck === true,
            meta[i].done === true,
            ex?.status as string | null | undefined,
          );
          rec.completed_at = rec.status === COMPLETED_STATUS
            ? ((ex?.completed_at as string | null) ?? new Date().toISOString())
            : null;
        });
      }

      // Se mantiene el nombre/forma por compatibilidad con el frontend del
      // modal de import; ya no se usa el reloj, queda siempre vacío.
      const conflictSkipped: {
        row: number;
        serviceId: string;
        reason: string;
      }[] = [];

      const unchangedSkipped: { row: number; serviceId: string }[] = [];

      const finalRecords: ParsedRecord[] = [];
      const finalMeta: typeof meta = [];
      // ★ Mismo service_id ya existente pero que pertenece al OTRO Sheet:
      // no se toca (ni se pisa ni se roba). Se informa para resolverlo a mano.
      const crossSheetConflicts: {
        row: number;
        serviceId: string;
        existsIn: string;
      }[] = [];

      records.forEach((rec, i) => {
        const existing = existingByServiceId.get(rec.service_id);

        if (profile && existing) {
          const owner = (existing.sheet_source as string | null) ?? "brujas";
          if (owner !== profile.key) {
            crossSheetConflicts.push({
              row: meta[i].row,
              serviceId: rec.service_id,
              existsIn: owner,
            });
            return;
          }
        }

        if (existing && recordsEqual(rec, existing)) {
          unchangedSkipped.push({
            row: meta[i].row,
            serviceId: rec.service_id,
          });
          return;
        }

        if (profile) rec.sheet_source = profile.key;
        finalRecords.push(rec);
        finalMeta.push(meta[i]);
      });

      const report = {
        generatedIds,
        skipped,
        duplicates,
        missingColumns,
        ignoredHeaders,
        unmatched: [...unmatched].sort(),
        pairedGuides: [...pairedGuides].sort(),
        wouldCreateGuides,
        createdGuides,
        guideDoubts,
        futureChecksIgnored,
        conflictSkipped,
        unchangedSkipped,
        marksApplied: marksOn,
        keptGuides,
        sheet: profile?.key ?? null,
        skippedBeforeMinDate,
        crossSheetConflicts,
        wouldCreateDirectory: dryRun ? wouldCreateDirectory : undefined,
      };

      if (dryRun) {
        return json({
          success: true,
          dryRun: true,
          wouldImport: finalRecords.length,
          wouldWriteBackIds: generatedIds,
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

      const writeBack: { attempted: number; written: number; error?: string } =
        { attempted: 0, written: 0 };
      const toWrite = finalMeta
        .map((m, i) => ({ ...m, id: finalRecords[i].service_id, i }))
        .filter((m) => m.generated && okIdx.has(m.i));
      writeBack.attempted = toWrite.length;

      if (toWrite.length) {
        try {
          const start = parseRangeStart(sheetRange);
          const col = colLetter(start.colIdx + parsed.idCol);
          const data = toWrite.map((m) => ({
            range: `${start.sheet}!${col}${start.row - 1 + m.row}`,
            values: [[m.id]],
          }));
          const wb = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ valueInputOption: "RAW", data }),
            },
          );
          if (!wb.ok) throw new Error(`(${wb.status}) ${await wb.text()}`);
          writeBack.written = toWrite.length;
        } catch (e) {
          writeBack.error = e instanceof Error ? e.message : String(e);
        }
      }

      // TEMPORAL — DIAGNÓSTICO DETALLADO Sheet → webapp (guías).
      // Bórralo cuando los cuatro campos de guía se guarden bien de forma estable.
      const GUIDE_SLOTS = [
        { key: "guide_lead_id", label: "lead" },
        { key: "backup_1_id", label: "backup1" },
        { key: "backup_2_id", label: "backup2" },
        { key: "backup_3_id", label: "backup3" },
      ] as const;

      const classify = (serviceId: string): string =>
        finalRecords.some((r) => r.service_id === serviceId)
          ? "TO_UPSERT"
          : unchangedSkipped.some((u) => u.serviceId === serviceId)
          ? "UNCHANGED"
          : "OTHER";

      const describeRow = (i: number) => {
        const rec = records[i];
        const existing = existingByServiceId.get(rec.service_id);
        return {
          row: meta[i].row,
          serviceId: rec.service_id,
          classification: classify(rec.service_id),
          status: rec.status,
          struck: meta[i].struck,
          done: meta[i].done,
          sheetRawNames: {
            lead: refs[i].guide_lead_id,
            backup1: refs[i].backup_1_id,
            backup2: refs[i].backup_2_id,
            backup3: refs[i].backup_3_id,
          },
          sheetResolvedIds: {
            lead: rec.guide_lead_id ?? null,
            backup1: rec.backup_1_id ?? null,
            backup2: rec.backup_2_id ?? null,
            backup3: rec.backup_3_id ?? null,
          },
          dbIds: existing
            ? {
              lead: existing.guide_lead_id ?? null,
              backup1: existing.backup_1_id ?? null,
              backup2: existing.backup_2_id ?? null,
              backup3: existing.backup_3_id ?? null,
            }
            : "(fila nueva, no existía en la BD)",
          sheetLastEdit: meta[i].sheetLastEdit,
          databaseUpdatedAt: existing?.updated_at ?? null,
        };
      };

      const unresolvedGuideNames: {
        row: number;
        serviceId: string;
        slot: string;
        rawName: string;
        normalized: string;
      }[] = [];
      const guideChangedIdx: number[] = [];
      let lastEditedIdx = -1;

      records.forEach((rec, i) => {
        const existing = existingByServiceId.get(rec.service_id);

        for (const s of GUIDE_SLOTS) {
          const rawName = refs[i][s.key];
          if (rawName && !rec[s.key]) {
            unresolvedGuideNames.push({
              row: meta[i].row,
              serviceId: rec.service_id,
              slot: s.label,
              rawName,
              normalized: norm(rawName),
            });
          }
        }

        const changed = GUIDE_SLOTS.some(
          (s) => (rec[s.key] ?? null) !== (existing?.[s.key] ?? null),
        );
        if (changed) guideChangedIdx.push(i);

        const t = meta[i].sheetLastEdit;
        if (
          t &&
          (lastEditedIdx === -1 ||
            t > (meta[lastEditedIdx].sheetLastEdit as string))
        ) lastEditedIdx = i;
      });

      console.log(
        "DEBUG import_tours DETALLADO:",
        JSON.stringify(
          {
            totalParsed: records.length,
            totalToUpsert: finalRecords.length,
            totalUpserted: totalInserted,
            unchangedCount: unchangedSkipped.length,
            marksApplied: marksOn,
            lastEditedRow: lastEditedIdx >= 0
              ? describeRow(lastEditedIdx)
              : null,
            guideChangesOnly: guideChangedIdx.map(describeRow),
            unresolvedGuideNames,
            errors,
            skipped,
          },
          null,
          2,
        ),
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

    // ---------------- ★ BACKFILL DE MARCAS (BD → Sheet) ----------------
    // Marca la casilla (A) de los tours Finalizados y tacha los Cancelados de
    // UNA pestaña. Ejecútalo ANTES de activar SHEET_STATUS_MARKS, una vez por
    // pestaña "Agenda <Mes>". Parámetros: range (pestaña), dryRun, mode:
    //  · "merge" (por defecto): solo AÑADE marcas (check/tachado donde la BD lo
    //    pide). Nunca quita las que ya tenga el Sheet → seguro para el Sheet
    //    real: sus marcas actuales se importan luego a la BD.
    //  · "overwrite": el Sheet queda IGUAL que la BD (también quita marcas).
    if (action === "sync_status_marks") {
      if (!range) throw new Error("Se requiere 'range' (pestaña).");
      const overwrite = body.mode === "overwrite";
      const base =
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;
      const authHeader = { Authorization: `Bearer ${accessToken}` };

      const readRes = await gfetch(
        `${base}/values/${
          encodeURIComponent(range)
        }?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
        { headers: authHeader },
      );
      if (!readRes.ok) {
        throw new Error(`Error leyendo Sheet: ${await readRes.text()}`);
      }
      const rows: Cell[][] = (await readRes.json()).values || [];
      const parsed = parseAgenda(rows);
      if (parsed.cols.done === -1) {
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

      const start = parseRangeStart(range);
      const tabName = start.sheet.replace(/^'|'$/g, "").replace(/''/g, "'");
      const metaRes = await gfetch(
        `${base}?fields=sheets.properties(sheetId,title)`,
        { headers: authHeader },
      );
      if (!metaRes.ok) {
        throw new Error(`Error leyendo pestañas: ${await metaRes.text()}`);
      }
      const sheetId = ((await metaRes.json()).sheets ?? [])
        .find((s: any) => s.properties.title === tabName)?.properties.sheetId;
      if (sheetId === undefined) {
        throw new Error(`No encontré la pestaña ${tabName}`);
      }

      const colA = colLetter(start.colIdx + parsed.cols.done);
      const writes: { range: string; values: unknown[][] }[] = [];
      const requests: unknown[] = [];
      let nDone = 0;
      let nCancelled = 0;

      parsed.records.forEach((rec, i) => {
        const t = dbById.get(rec.service_id);
        if (!t) return; // fila del Sheet que aún no está en la BD
        const row = start.row - 1 + parsed.meta[i].row;
        const cancelled = isCancelledRow(t);
        const done = isDoneRow(t);
        if (done) nDone++;
        if (cancelled) nCancelled++;
        if (done || overwrite) {
          writes.push({
            range: `${start.sheet}!${colA}${row}`,
            values: [[done]],
          });
        }
        if (cancelled || overwrite) {
          requests.push(
            strikeRequest(
              sheetId,
              row,
              cancelled,
              start.colIdx + parsed.cols.done + 1,
            ),
          );
        }
      });

      if (dryRun) {
        return json({
          success: true,
          dryRun: true,
          mode: overwrite ? "overwrite" : "merge",
          checksToWrite: writes.length,
          strikesToApply: requests.length,
          nDone,
          nCancelled,
        });
      }

      if (writes.length) {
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
        mode: overwrite ? "overwrite" : "merge",
        checksWritten: writes.length,
        strikesApplied: requests.length,
        nDone,
        nCancelled,
      });
    }

    // ---------------- IMPORTAR GUÍAS LOCALES ----------------
    if (action === "import_guides") {
      let sheetRange: string = range;
      if (!sheetRange) {
        const metaRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        if (!metaRes.ok) {
          throw new Error(
            `Error leyendo pestañas (${metaRes.status}): ${await metaRes
              .text()}`,
          );
        }
        const titles: string[] = ((await metaRes.json()).sheets || []).map((
          s: any,
        ) => s.properties.title);
        const wanted = "base guias locales";
        const found = titles.find((t) =>
          norm(t).replace(/[_\s]+/g, " ") === wanted
        );
        if (!found) {
          throw new Error(
            `No encontré la pestaña 'Base_Guías Locales'. Pestañas: ${
              titles.join(", ")
            }`,
          );
        }
        sheetRange = `'${found.replace(/'/g, "''")}'`;
      }

      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${
          encodeURIComponent(sheetRange)
        }`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (!res.ok) {
        throw new Error(
          `Error leyendo guías (${res.status}): ${await res.text()}`,
        );
      }
      const rows: Cell[][] = (await res.json()).values || [];

      const { guides, skipped, warnings } = parseGuides(rows);

      const { data: existingRows, error: exErr } = await supabase
        .from("guides").select(
          "id, name, city, languages, email, phone, notes",
        );
      if (exErr) {
        throw new Error(`No pude leer la tabla guides: ${exErr.message}`);
      }
      const existing = new Map<string, Record<string, unknown>>();
      for (const g of existingRows || []) existing.set(norm(g.name), g);

      const toInsert: Record<string, unknown>[] = [];
      const toUpdate: {
        id: string;
        name: string;
        patch: Record<string, unknown>;
      }[] = [];
      let unchanged = 0;
      const existingList = (existingRows || []) as {
        id: string;
        name: string;
      }[];
      const pairedByAlias: { sheet: string; db: string }[] = [];
      for (const g of guides) {
        let cur = existing.get(norm(g.name));
        if (!cur) {
          const m = matchGuide(g.name, existingList);
          if (m.id && (m.how === "alias" || m.how === "fuzzy")) {
            cur = existing.get(norm(m.candidates[0]));
            if (cur) pairedByAlias.push({ sheet: g.name, db: m.candidates[0] });
          }
        }
        if (!cur) {
          toInsert.push({ id: crypto.randomUUID(), ...g });
        } else {
          const patch = fillBlankPatch(cur, g);
          if (Object.keys(patch).length) {
            toUpdate.push({ id: cur.id as string, name: g.name, patch });
          } else unchanged++;
        }
      }

      const summary = {
        sheet: sheetRange,
        pairedByAlias,
        readFromSheet: guides.length,
        toInsert: toInsert.length,
        toInsertNames: toInsert.map((g) => g.name),
        toFillBlanks: toUpdate.length,
        unchanged,
        skipped,
        warnings,
      };
      if (dryRun) {
        return json({
          success: true,
          dryRun: true,
          ...summary,
          sample: toInsert.slice(0, 3),
          fillSample: toUpdate.slice(0, 3),
        });
      }

      const errors: string[] = [];
      let inserted = 0;
      let updated = 0;
      for (const batch of chunkArray(toInsert, 100)) {
        const { error } = await supabase.from("guides").insert(batch);
        if (error) errors.push(error.message);
        else inserted += batch.length;
      }
      for (const u of toUpdate) {
        const { error } = await supabase.from("guides").update(u.patch).eq(
          "id",
          u.id,
        );
        if (error) errors.push(`${u.name}: ${error.message}`);
        else updated++;
      }
      return json({
        success: errors.length === 0,
        inserted,
        filledBlanks: updated,
        ...summary,
        errors,
      });
    }

    // ---------------- GUÍAS ASIGNABLES POR FILA (desplegables) ----------------
    if (action === "get_assignable_guides") {
      if (!range) {
        throw new Error("Se requiere 'range' (nombre de la pestaña).");
      }
      const result = await getAssignableGuidesForSheet(
        supabase,
        accessToken,
        spreadsheetId,
        range,
        body.fromDate,
      );
      return json({ success: true, ...result });
    }

    return json({ error: "Acción no válida." }, 400);
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
