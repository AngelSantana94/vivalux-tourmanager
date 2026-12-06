import * as XLSX from "npm:xlsx@0.18.5";
import { JWT } from "npm:google-auth-library@9.1.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// =============================================================================
// import-tour-document
// -----------------------------------------------------------------------------
// Importa el Excel que un operador le manda a Rocío. FORMATOS (se detectan por
// el texto de las cabeceras, nunca por posición):
//   · Bespoke:    GRUPO | TTL PAX | TOUR LEADER | TEL. | BRUJAS | HR | BRUSELAS | HR
//   · EME Travel: Fecha Brujas | Circuito | Guía | Pasajeros circuito
//                 (se reconoce por la cabecera "Circuito"; el operador es
//                 siempre EME_OPERATOR_NAME)
//
// AGENDA DE DESTINO: todas las acciones aceptan `agenda: "brujas" | "bruselas"`
// (por defecto "brujas"). Decide (1) en qué Sheet se comprueban las pestañas de
// mes y (2) a qué Sheet va cada tour NUEVO (city, meeting_point y sheet_source,
// igual que los perfiles de sync-google-sheets). Un tour que ya existe se
// completa en SU propio Sheet (su sheet_source), elijas la agenda que elijas.
//
// ACCIONES (todas exigen coordinadora: rpc is_admin, o la service role key):
//   preview      { fileBase64, agenda }  lee el Excel; por hoja devuelve las
//                                    filas leídas (`rows`, editables), el plan
//                                    (`sample`), el `format` detectado y los
//                                    avisos (`newLeaders`, meses sin pestaña...).
//                                    No escribe nada.
//   preview_rows { rows, agenda }    lo mismo para una lista de filas ya
//                                    editadas por la coordinadora (sin Excel).
//   confirm      { rows, agenda }    escribe esas filas. (Compatibilidad:
//                                    { fileBase64, sheetName } también vale.)
//   add_leaders  { leaders }         crea tour leaders aprobados desde los
//                                    avisos de la vista previa.
//
// Las filas editables (RowInput) son: grupo (null = "Sin ID"), date, start_time,
// pax, phone, leader. Además viajan, sin que la coordinadora los edite:
// `operator` (lo fija el formato) y `source_leader` (texto original de la celda
// Guía, solo informativo). IDs, operador, periodo y estado se recalculan
// siempre aquí.
//
// REGLAS DE ESCRITURA (igual que import-tour-photo):
// - Tour NUEVO  -> se inserta (ignoreDuplicates: nunca pisa nada).
// - Tour que YA EXISTE -> SOLO se rellenan campos vacíos: hora, periodo (si era
//   NT), pax (si es null/0), operador, tour leader, teléfono.
//   NUNCA se tocan status, fecha, ciudad, punto de encuentro, guías, notas.
// - ID: se crea EXACTAMENTE igual que parseAgenda en sync-google-sheets:
//     · ID real  -> el GRUPO / Circuito tal cual, solo sin espacios (sin tocar
//       mayúsculas).
//     · "Sin ID" -> TM-YYYYMMDD-slug(operador,8)-slug(leader,14).
//     · Repetidos dentro del Excel: generados -> sufijo -2, -3...;
//       reales -> ID@fecha (y #n si hace falta).
//   GENERATED_ID_PREFIX y slug() deben seguir idénticos a los de esa edge.
// - Mismo ID con OTRA fecha -> es otro tour: se guarda como ID@fecha.
// - Filas con TOUR LEADER = "Cancelado" se descartan.
// - BRUSELAS (columna del formato Bespoke) se detecta pero NO se procesa.
// - EME Travel: la columna Guía es el TOUR LEADER (guía correo / acompañante),
//   nunca el guía local (el Guía Lead se asigna después). Se empareja con los
//   tour leaders de la BD; si no sale UNO solo, queda en blanco. Nunca crea
//   tour leaders nuevos. No trae hora => start_time null y periodo NT.
// - MESES SIN PESTAÑA: mientras se use el Sheet, un tour cuya fecha cae en un
//   mes sin pestaña "Agenda <Mes>" NO se importa (si no, el webhook fallaría
//   en silencio). Se avisa como error, UNO POR MES (no por tour). Las pestañas
//   se leen del Sheet de la agenda elegida en cada petición. Cuando se jubile
//   el Sheet: secret REQUIRE_SHEET_TAB=false y la regla desaparece.
// - TOUR LEADERS NUEVOS: la vista previa los avisa (con nombres parecidos ya
//   registrados, p. ej. "Kali Tours" ~ "Kali") y la interfaz no deja confirmar
//   hasta que se añaden (add_leaders) o se corrigen.
// =============================================================================

const BESPOKE_PROVIDER_ID = "be3caa85-f4f2-4d3f-b089-bc4de92dbea4";
const BESPOKE_PROVIDER_NAME = "Bespoke";
const GENERATED_ID_PREFIX = "TM-"; // igual que en sync-google-sheets
const MAX_ROWS = 500;

// Operador del formato "Fecha Brujas | Circuito | Guía | Pasajeros circuito".
// ⚠ Debe coincidir con tour_operators.name (se compara sin tildes ni
// mayúsculas). Si no existe, confirm lo crea con este nombre.
const EME_OPERATOR_NAME = "EME Travel";
const OPERATORS_BY_FORMAT = new Set([EME_OPERATOR_NAME]);

type AgendaKey = "brujas" | "bruselas";
const AGENDA_LABEL: Record<AgendaKey, string> = {
  brujas: "Brujas",
  bruselas: "Bruselas",
};
// Mismo ID que BRUSELAS_SHEET_ID de sync-google-sheets
const BRUSELAS_SHEET_ID = "1c5kifi4-DK8737zF70lUQFT3Ja2AHfLSWIzrrhbA4Hw";

// Pon true SOLO si la tabla `tour_leaders` tiene la columna provider_id.
// Si la pones en true y no existe, crear tour leaders fallará con un error visible.
const LEADERS_HAVE_PROVIDER_ID = false;

type Cell = string | number | boolean | null | undefined;
type Sb = ReturnType<typeof createClient>;

const norm = (v: unknown): string =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const clean = (v: unknown): string | null => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s === "" || s === "-" ? null : s;
};

const blank = (v: unknown) => v == null || String(v).trim() === "";

// Idéntico al de sync-google-sheets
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

function parseDate(v: Cell): string | null {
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

function timePeriodOf(time24: string | null): "AM" | "PM" | "NT" {
  if (!time24) return "NT";
  return parseInt(time24.slice(0, 2), 10) < 12 ? "AM" : "PM";
}

function parsePax(v: Cell): { pax: number | null; raw: string | null } {
  if (typeof v === "number") return { pax: Math.round(v), raw: null };
  const s = clean(v);
  if (!s) return { pax: null, raw: null };
  if (/^\d+$/.test(s)) return { pax: parseInt(s, 10), raw: null };
  const m = s.match(/^(\d+)/);
  return { pax: m ? parseInt(m[1], 10) : null, raw: s };
}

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

function detectOperatorFromGrupo(grupo: string): string | null {
  if (/^[A-Za-z]+\d+[A-Za-z]?$/.test(grupo)) return "ExaTravel";
  if (/^\d+-\d+$/.test(grupo)) return "BeyTours";
  return null;
}

const isCancelledLeader = (l: string | null) => norm(l) === "cancelado";

interface ColumnMap {
  grupo: number;
  pax: number;
  leader: number;
  phone: number;
  brujasDate: number;
  brujasHr: number;
  bruselasDate: number; // detectada pero ignorada
  bruselasHr: number; // detectada pero ignorada
}

function mapColumns(
  rawHeaders: Cell[],
): { c: ColumnMap; missingColumns: string[] } {
  const H = rawHeaders.map(norm);
  const c: ColumnMap = {
    grupo: findCol(H, (h) => h === "grupo"),
    pax: findCol(H, (h) => h === "ttl pax", (h) => h.includes("pax")),
    leader: findCol(H, (h) => h === "tour leader", (h) => h.includes("leader")),
    phone: findCol(H, (h) => h === "tel.", (h) => h.startsWith("tel")),
    brujasDate: findCol(H, (h) => h === "brujas"),
    brujasHr: -1,
    bruselasDate: findCol(H, (h) => h === "bruselas"),
    bruselasHr: -1,
  };
  const hrIdx = H.reduce<number[]>(
    (acc, h, i) => (h === "hr" ? [...acc, i] : acc),
    [],
  );
  c.brujasHr = hrIdx.find((i) => i > c.brujasDate) ?? -1;
  c.bruselasHr = hrIdx.find((i) => i > c.bruselasDate && i !== c.brujasHr) ??
    -1;

  const required: [keyof ColumnMap, string][] = [
    ["grupo", "GRUPO"],
    ["pax", "TTL PAX"],
    ["leader", "TOUR LEADER"],
    ["phone", "TEL."],
    ["brujasDate", "BRUJAS"],
  ];
  const missingColumns = required.filter(([k]) => c[k] === -1).map(([, l]) =>
    l
  );
  return { c, missingColumns };
}

// ─── FILAS ──────────────────────────────────────────────────────────────────
// Lo que se lee del Excel y lo que edita la coordinadora. Todo lo demás
// (ID final, operador, periodo, estado) se deriva en toParsed().
interface RowInput {
  grupo: string | null; // null = "Sin ID"
  date: string; // YYYY-MM-DD
  start_time: string | null; // HH:MM:SS
  pax: number | null;
  phone: string | null;
  leader: string | null;
  operator?: string | null; // lo fija el formato del documento; null = se deduce del ID
  source_leader?: string | null; // texto original de la celda "Guía" (solo informativo)
}

interface ParsedRow {
  index: number; // posición en la lista de RowInput
  service_id: string; // regla de parseAgenda (ver cabecera)
  generated: boolean; // true si era "Sin ID" y se generó TM-...
  date: string;
  start_time: string | null;
  timePeriod: "AM" | "PM" | "NT";
  pax: number | null;
  tour_leader_phone: string | null;
  operatorName: string | null;
  leaderName: string | null;
  providerName: string;
  source_leader: string | null;
}

// ─── FORMATO BESPOKE: GRUPO | TTL PAX | TOUR LEADER | TEL. | BRUJAS | HR ────
function parseBespokeSheet(rows: Cell[][]): {
  inputs: RowInput[];
  skipped: { row: number; reason: string }[];
  missingColumns: string[];
} {
  let hIdx = rows.findIndex((r) => r.some((c) => norm(c) === "grupo"));
  if (hIdx === -1) hIdx = 0;
  const { c, missingColumns } = mapColumns(rows[hIdx] || []);
  if (c.grupo === -1) {
    throw new Error(
      `No encontré la cabecera 'GRUPO'. Cabeceras leídas: ${
        (rows[hIdx] || []).map(clean).filter(Boolean).join(", ") || "(ninguna)"
      }`,
    );
  }

  const get = (r: Cell[], i: number): Cell => (i === -1 ? null : r[i]);
  const inputs: RowInput[] = [];
  const skipped: { row: number; reason: string }[] = [];

  for (let n = hIdx + 1; n < rows.length; n++) {
    const r = rows[n] || [];
    const grupo = clean(get(r, c.grupo));
    if (!grupo) continue;

    const leaderName = clean(get(r, c.leader));
    if (isCancelledLeader(leaderName)) {
      skipped.push({
        row: n + 1,
        reason:
          "Tour leader marcado como 'Cancelado' — se descarta automáticamente",
      });
      continue;
    }

    const date = parseDate(get(r, c.brujasDate));
    if (!date) {
      skipped.push({
        row: n + 1,
        reason: `Fecha inválida o vacía en BRUJAS (${
          JSON.stringify(get(r, c.brujasDate))
        })`,
      });
      continue;
    }

    const { pax } = parsePax(get(r, c.pax));
    const grupoClean = grupo.replace(/\s+/g, "");
    const generated = /^sin\s*id$/i.test(grupoClean);

    inputs.push({
      grupo: generated ? null : grupoClean,
      date,
      start_time: parseTime(get(r, c.brujasHr)),
      pax,
      phone: clean(get(r, c.phone)),
      leader: leaderName,
    });
    // BRUSELAS + HR: ignorado a propósito en este MVP.
  }

  return { inputs, skipped, missingColumns };
}

// ─── FORMATO EME TRAVEL: Fecha Brujas | Circuito | Guía | Pasajeros circuito ─
const lkey = (s: unknown) => norm(s).replace(/[^a-z0-9]+/g, " ").trim();

// Exacto primero; si no, coincidencia por palabras (misma regla que
// matchGuide de sync-google-sheets: como mucho UNA palabra de más).
function leaderMatches(candidate: string, leaders: NameRow[]): NameRow[] {
  const k = lkey(candidate);
  if (!k) return [];
  const exact = leaders.filter((l) => lkey(l.name) === k);
  if (exact.length) return exact;
  const cw = k.split(" ");
  return leaders.filter((l) => {
    const lw = lkey(l.name).split(" ");
    const sheetInDb = cw.every((w) => lw.includes(w));
    const dbInSheet = lw.every((w) => cw.includes(w)) &&
      cw.length <= lw.length + 1;
    return sheetInDb || dbInSheet;
  });
}

// "David Parra / César" -> ["David Parra", "César"]
// "Enrique (Jowan)"     -> ["Enrique (Jowan)", "Enrique", "Jowan"]
function leaderCandidates(raw: string): string[] {
  const out: string[] = [];
  const add = (s: string | null) => {
    const v = clean(s);
    if (v && !out.some((o) => lkey(o) === lkey(v))) out.push(v);
  };
  for (const part of raw.split(/[\/;&+,]|\sy\s/i)) {
    add(part);
    add(part.replace(/\([^)]*\)/g, " "));
    for (const m of part.matchAll(/\(([^)]*)\)/g)) add(m[1]);
  }
  return out;
}

// Solo asigna si sale UN único tour leader distinto; con 0 o varios => null.
function resolveLeaderCell(raw: string, leaders: NameRow[]): string | null {
  const hits = new Map<string, NameRow>();
  for (const cand of leaderCandidates(raw)) {
    for (const l of leaderMatches(cand, leaders)) hits.set(l.id, l);
  }
  return hits.size === 1 ? [...hits.values()][0].name : null;
}

const isEmeFormat = (rows: Cell[][]): boolean =>
  rows.slice(0, 15).some((r) => r.some((c) => norm(c) === "circuito"));

function parseEmeSheet(rows: Cell[][], leaders: NameRow[]): {
  inputs: RowInput[];
  skipped: { row: number; reason: string }[];
  missingColumns: string[];
} {
  const hIdx = rows.findIndex((r) => r.some((c) => norm(c) === "circuito"));
  const rawHeaders = rows[hIdx] || [];
  const H = rawHeaders.map(norm);
  const c = {
    circuito: findCol(H, (h) => h === "circuito"),
    date: findCol(H, (h) => h === "fecha brujas", (h) => h.startsWith("fecha")),
    leader: findCol(H, (h) => h === "guia", (h) => h.startsWith("guia")),
    pax: findCol(
      H,
      (h) => h === "pasajeros circuito",
      (h) => h.includes("pasajeros"),
      (h) => h.includes("pax"),
    ),
  };
  if (c.date === -1) {
    throw new Error(
      `No encontré la columna de fecha ('Fecha Brujas'). Cabeceras leídas: ${
        rawHeaders.map(clean).filter(Boolean).join(", ") || "(ninguna)"
      }`,
    );
  }
  const missingColumns: string[] = [];
  if (c.leader === -1) missingColumns.push("Guía");
  if (c.pax === -1) missingColumns.push("Pasajeros circuito");

  const get = (r: Cell[], i: number): Cell => (i === -1 ? null : r[i]);
  const inputs: RowInput[] = [];
  const skipped: { row: number; reason: string }[] = [];

  for (let n = hIdx + 1; n < rows.length; n++) {
    const r = rows[n] || [];
    const circuito = clean(get(r, c.circuito));
    const rawDate = get(r, c.date);
    const rawLeader = clean(get(r, c.leader));
    const { pax } = parsePax(get(r, c.pax));

    if (!circuito && blank(rawDate) && !rawLeader && pax == null) continue;
    if (!circuito) {
      skipped.push({ row: n + 1, reason: "Fila sin Circuito (ID)" });
      continue;
    }
    if (isCancelledLeader(rawLeader)) {
      skipped.push({
        row: n + 1,
        reason: "Guía marcado como 'Cancelado' — se descarta automáticamente",
      });
      continue;
    }
    const date = parseDate(rawDate);
    if (!date) {
      skipped.push({
        row: n + 1,
        reason: `Fecha inválida o vacía (${JSON.stringify(rawDate)})`,
      });
      continue;
    }

    const grupoClean = circuito.replace(/\s+/g, "");
    inputs.push({
      grupo: /^sinid$/i.test(grupoClean) ? null : grupoClean,
      date,
      start_time: null, // este formato no trae hora => periodo NT
      pax,
      phone: null,
      leader: rawLeader ? resolveLeaderCell(rawLeader, leaders) : null,
      operator: EME_OPERATOR_NAME,
      source_leader: rawLeader,
    });
  }
  return { inputs, skipped, missingColumns };
}

function parseSheet(rows: Cell[][], leaders: NameRow[]) {
  return isEmeFormat(rows)
    ? { ...parseEmeSheet(rows, leaders), format: "eme" as const }
    : { ...parseBespokeSheet(rows), format: "bespoke" as const };
}

// Valida lo que manda el cliente: nunca se fía de él.
function sanitizeRows(raw: unknown): RowInput[] {
  if (!Array.isArray(raw)) throw new Error("Se requiere 'rows' (array).");
  if (raw.length > MAX_ROWS) {
    throw new Error(`Demasiadas filas (${raw.length}). Máximo ${MAX_ROWS}.`);
  }
  return raw.map((r, i) => {
    const n = i + 1;
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;

    const date = parseDate(o.date as Cell);
    if (!date) throw new Error(`Fila ${n}: fecha no válida.`);

    let start_time: string | null = null;
    if (clean(o.start_time)) {
      start_time = parseTime(o.start_time as Cell);
      if (!start_time) throw new Error(`Fila ${n}: hora no válida.`);
    }

    let pax: number | null = null;
    if (o.pax !== null && o.pax !== undefined && o.pax !== "") {
      const p = Number(o.pax);
      if (!Number.isInteger(p) || p < 0 || p > 999) {
        throw new Error(`Fila ${n}: pax no válidos.`);
      }
      pax = p;
    }

    const grupo = clean(o.grupo)?.replace(/\s+/g, "").slice(0, 60) ?? null;
    const op = clean(o.operator);
    return {
      grupo,
      date,
      start_time,
      pax,
      phone: clean(o.phone)?.slice(0, 40) ?? null,
      leader: clean(o.leader)?.slice(0, 100) ?? null,
      operator: op && OPERATORS_BY_FORMAT.has(op) ? op : null,
      source_leader: clean(o.source_leader)?.slice(0, 200) ?? null,
    };
  });
}

// RowInput -> ParsedRow: aquí se deriva el ID, el operador y el periodo.
function toParsed(inputs: RowInput[]): ParsedRow[] {
  return inputs.map((r, index) => {
    const leaderName = clean(r.leader);
    const grupoClean = clean(r.grupo)?.replace(/\s+/g, "") ?? null;
    const generated = !grupoClean || /^sin\s*id$/i.test(grupoClean);
    // Operador: el que fija el formato del documento; si no, se deduce del ID.
    const operatorName = clean(r.operator) ??
      (generated ? null : detectOperatorFromGrupo(grupoClean!));
    const service_id = generated
      ? `${GENERATED_ID_PREFIX}${r.date.replace(/-/g, "")}-${
        slug(operatorName, 8)
      }-${slug(leaderName, 14)}`
      : grupoClean!;
    return {
      index,
      service_id,
      generated,
      date: r.date,
      start_time: r.start_time,
      timePeriod: timePeriodOf(r.start_time),
      pax: r.pax,
      tour_leader_phone: clean(r.phone),
      operatorName,
      leaderName,
      providerName: BESPOKE_PROVIDER_NAME,
      source_leader: clean(r.source_leader),
    };
  });
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// ─── BD ─────────────────────────────────────────────────────────────────────
type NameRow = { id: string; name: string };

async function loadRows(supabase: Sb, table: string): Promise<NameRow[]> {
  const { data, error } = await supabase.from(table).select("id, name");
  if (error) throw new Error(`No pude leer '${table}': ${error.message}`);
  return (data ?? []) as NameRow[];
}

const rowsToMap = (rows: NameRow[]): Map<string, string> => {
  const map = new Map<string, string>();
  for (const row of rows) map.set(norm(row.name), row.id);
  return map;
};

async function resolveOrCreateByName(
  supabase: Sb,
  table: string,
  names: (string | null)[],
  extraForInsert?: (name: string) => Record<string, unknown>,
): Promise<Map<string, string>> {
  const map = rowsToMap(await loadRows(supabase, table));
  const missing = [...new Set(names.filter((n): n is string => !!n))].filter(
    (n) => !map.has(norm(n)),
  );
  if (missing.length) {
    const rows = missing.map((n) => ({
      id: crypto.randomUUID(),
      name: n,
      ...(extraForInsert ? extraForInsert(n) : {}),
    }));
    const { data: inserted, error: insErr } = await supabase.from(table)
      .insert(rows).select("id, name");
    if (insErr) {
      throw new Error(`No pude crear en '${table}': ${insErr.message}`);
    }
    for (const row of (inserted ?? []) as NameRow[]) {
      map.set(norm(row.name), row.id);
    }
  }
  return map;
}

// Solo lectura: lo mismo en preview y en confirm.
const loadOperatorMap = async (supabase: Sb) =>
  rowsToMap(await loadRows(supabase, "tour_operators"));

const leaderExtra = (phone: string | null) => ({
  phone,
  ...(LEADERS_HAVE_PROVIDER_ID ? { provider_id: BESPOKE_PROVIDER_ID } : {}),
});

// ─── TOURS EXISTENTES ───────────────────────────────────────────────────────
interface ExistingTour {
  id: string;
  service_id: string;
  date: string | null;
  status: string | null;
  start_time: string | null;
  pax: number | null;
  period: string | null;
  tour_operator_id: string | null;
  tour_leader_id: string | null;
  tour_leader_phone: string | null;
  sheet_source: string | null;
}

const EX_COLS =
  "id, service_id, date, status, start_time, pax, period, tour_operator_id, tour_leader_id, tour_leader_phone, sheet_source";

// Clave = service_id exacto (misma comparación que usa el resto del proyecto).
async function loadExisting(
  supabase: Sb,
  parsed: ParsedRow[],
): Promise<Map<string, ExistingTour>> {
  const map = new Map<string, ExistingTour>();
  if (!parsed.length) return map;
  const add = (r: Record<string, unknown>) =>
    map.set(String(r.service_id), r as unknown as ExistingTour);

  // 1) Todos los tours del rango de fechas del Excel (paginado: el límite por
  //    defecto de Supabase es 1000 filas).
  const dates = parsed.map((p) => p.date).sort();
  const PAGE = 1000;
  for (let from = 0;; from += PAGE) {
    const { data, error } = await supabase
      .from("tours")
      .select(EX_COLS)
      .gte("date", dates[0])
      .lte("date", dates[dates.length - 1])
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`No pude leer 'tours': ${error.message}`);
    for (const r of (data ?? []) as Record<string, unknown>[]) add(r);
    if (!data || data.length < PAGE) break;
  }

  // 2) Mismo ID exacto en otra fecha fuera del rango (y variantes ID@fecha).
  const ids = new Set<string>();
  for (const p of parsed) {
    ids.add(p.service_id);
    ids.add(`${p.service_id}@${p.date}`);
  }
  const list = [...ids];
  for (let i = 0; i < list.length; i += 100) {
    const { data, error } = await supabase
      .from("tours")
      .select(EX_COLS)
      .in("service_id", list.slice(i, i + 100));
    if (error) throw new Error(`No pude leer 'tours': ${error.message}`);
    for (const r of (data ?? []) as Record<string, unknown>[]) add(r);
  }
  return map;
}

// ─── PLAN ───────────────────────────────────────────────────────────────────
type FillField =
  | "start_time"
  | "period"
  | "pax"
  | "tour_operator_id"
  | "tour_leader_id"
  | "tour_leader_phone";

const FILL_LABEL: Record<FillField, string> = {
  start_time: "hora",
  period: "periodo",
  pax: "pax",
  tour_operator_id: "operador",
  tour_leader_id: "tour leader",
  tour_leader_phone: "teléfono",
};

interface PlanRow extends ParsedRow {
  action: "insert" | "fill" | "unchanged";
  existingId: string | null;
  fill: FillField[];
  note: string | null;
}

function buildPlan(
  parsed: ParsedRow[],
  existing: Map<string, ExistingTour>,
  agenda: AgendaKey,
): PlanRow[] {
  const seen = new Map<string, number>();
  const rows: PlanRow[] = [];

  for (const p of parsed) {
    const notes: string[] = [];
    let sid = p.service_id;

    // 1) Repetidos dentro del propio Excel
    const count = seen.get(sid) ?? 0;
    seen.set(sid, count + 1);
    if (count > 0) {
      if (p.generated) {
        sid = `${sid}-${count + 1}`;
      } else {
        const withDate = `${sid}@${p.date}`;
        sid = seen.has(withDate) ? `${withDate}#${count + 1}` : withDate;
      }
      seen.set(sid, 1);
      notes.push(`ID repetido en el Excel, se guarda como ${sid}`);
    }

    // 2) Mismo ID real con otra fecha en la BD => es otro tour
    let ex = existing.get(sid);
    if (ex && !p.generated && !sid.includes("@") && ex.date !== p.date) {
      const alt = `${sid}@${p.date}`;
      notes.push(
        `el ID ${sid} ya existe con fecha ${ex.date}: se guarda como ${alt}`,
      );
      sid = alt;
      ex = existing.get(alt);
    }

    if (!ex) {
      rows.push({
        ...p,
        service_id: sid,
        action: "insert",
        existingId: null,
        fill: [],
        note: notes.join("; ") || null,
      });
      continue;
    }

    // 3) Existe: solo rellenar vacíos
    const fill: FillField[] = [];
    if (blank(ex.start_time) && p.start_time) fill.push("start_time");
    if ((blank(ex.period) || ex.period === "NT") && p.timePeriod !== "NT") {
      fill.push("period");
    }
    if ((ex.pax == null || ex.pax === 0) && p.pax) fill.push("pax");
    if (!ex.tour_operator_id && p.operatorName) fill.push("tour_operator_id");
    if (!ex.tour_leader_id && p.leaderName) fill.push("tour_leader_id");
    if (blank(ex.tour_leader_phone) && p.tour_leader_phone) {
      fill.push("tour_leader_phone");
    }
    if (fill.length) {
      notes.push(`completa: ${fill.map((f) => FILL_LABEL[f]).join(", ")}`);
    }
    if (ex.status === "Inactivo") {
      notes.push("estaba Inactivo (no se reactiva)");
    }
    // El tour ya vive en una agenda: se completa allí, no en la elegida.
    const owner: AgendaKey = ex.sheet_source === "bruselas"
      ? "bruselas"
      : "brujas";
    if (owner !== agenda) {
      notes.push(
        `ya existe en la agenda de ${AGENDA_LABEL[owner]} (no en ${
          AGENDA_LABEL[agenda]
        }): se completa allí`,
      );
    }

    rows.push({
      ...p,
      service_id: ex.service_id, // se conserva el ID tal como está guardado
      action: fill.length ? "fill" : "unchanged",
      existingId: ex.id,
      fill,
      note: notes.join("; ") || null,
    });
  }
  return rows;
}

const summaryOf = (rows: PlanRow[]) => ({
  toInsert: rows.filter((r) => r.action === "insert").length,
  toFill: rows.filter((r) => r.action === "fill").length,
  unchanged: rows.filter((r) => r.action === "unchanged").length,
});

// ─── TOUR LEADERS NUEVOS ────────────────────────────────────────────────────
interface NewLeader {
  name: string;
  phone: string | null;
  rows: number[]; // índices de las filas afectadas (posición en la lista enviada)
  similar: string[]; // nombres ya existentes que se parecen (p. ej. "Kali")
}

const nameWords = (s: string) =>
  norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 2);

// Parecido = todas las palabras de uno están en el otro ("Kali" ~ "Kali Tours").
function similarNames(name: string, existing: string[]): string[] {
  const a = nameWords(name);
  if (!a.length) return [];
  const out: string[] = [];
  for (const e of existing) {
    const b = nameWords(e);
    if (!b.length || norm(e) === norm(name)) continue;
    if (a.every((w) => b.includes(w)) || b.every((w) => a.includes(w))) {
      out.push(e);
    }
    if (out.length === 3) break;
  }
  return out;
}

// Solo cuentan los tour leaders que de verdad se escribirían (filas nuevas, o
// tour leader vacío que se rellena).
function computeNewLeaders(
  plan: PlanRow[],
  leaderRows: NameRow[],
): NewLeader[] {
  const known = rowsToMap(leaderRows);
  const names = leaderRows.map((l) => l.name);
  const byLeader = new Map<string, NewLeader>();
  for (const r of plan) {
    const writes = r.action === "insert" || r.fill.includes("tour_leader_id");
    if (!writes || !r.leaderName || known.has(norm(r.leaderName))) continue;
    const k = norm(r.leaderName);
    const cur = byLeader.get(k) ?? {
      name: r.leaderName,
      phone: null,
      rows: [],
      similar: similarNames(r.leaderName, names),
    };
    cur.rows.push(r.index);
    if (!cur.phone && r.tour_leader_phone) cur.phone = r.tour_leader_phone;
    byLeader.set(k, cur);
  }
  return [...byLeader.values()];
}

// ─── MESES SIN PESTAÑA EN EL SHEET ──────────────────────────────────────────
// Mismos nombres que tabNameForDate() de sync-google-sheets ("Agenda <Mes>").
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
// MISMA regla que tabNameForDate() de sync-google-sheets (si cambia una,
// cambia la otra): hasta LEGACY_LAST_MONTH (incluido) las pestañas no llevan
// año ("Agenda Octubre"); desde el mes siguiente sí ("Agenda Noviembre 2026").
const LEGACY_LAST_MONTH = "2026-10";
const sheetTabForDate = (dateISO: string): string => {
  const base = `Agenda ${MESES_TAB[parseInt(dateISO.slice(5, 7), 10) - 1]}`;
  return dateISO.slice(0, 7) <= LEGACY_LAST_MONTH
    ? base
    : `${base} ${dateISO.slice(0, 4)}`;
};

// null = regla desactivada (REQUIRE_SHEET_TAB=false). Si no se pueden leer las
// pestañas, se lanza error: es preferible no importar nada a importar a ciegas.
// Lee las pestañas del Sheet de la AGENDA elegida (Brujas o Bruselas).
async function loadSheetTabs(agenda: AgendaKey): Promise<Set<string> | null> {
  if (Deno.env.get("REQUIRE_SHEET_TAB") === "false") return null;
  const email = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  const key = Deno.env.get("GOOGLE_PRIVATE_KEY");
  const spreadsheetId = agenda === "bruselas"
    ? (Deno.env.get("SYNC_SPREADSHEET_ID_BRUSELAS") || BRUSELAS_SHEET_ID)
    : Deno.env.get("SYNC_SPREADSHEET_ID");
  if (!email || !key || !spreadsheetId) {
    throw new Error(
      `No puedo comprobar las pestañas del Sheet de ${
        AGENDA_LABEL[agenda]
      } (faltan GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY o el ID del Sheet). No se ha importado nada. Si ya no usas el Sheet: REQUIRE_SHEET_TAB=false.`,
    );
  }
  const auth = new JWT({
    email,
    key: key.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  const { access_token } = await auth.authorize();
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${access_token}` } },
  );
  if (!res.ok) {
    throw new Error(
      `No pude leer las pestañas del Sheet de ${AGENDA_LABEL[agenda]} (${res.status}): ${await res
        .text()}. No se ha importado nada.`,
    );
  }
  const titles: string[] = ((await res.json()).sheets || []).map(
    (s: { properties: { title: string } }) => s.properties.title,
  );
  return new Set(titles.map(norm));
}

interface BlockedMonth {
  month: string;
  tab: string;
  count: number;
  firstDate: string;
  lastDate: string;
  sampleIds: string[];
  message: string;
}

// Separa las filas cuyo mes no tiene pestaña. Un bloque por mes.
function splitByMissingTabs(
  parsed: ParsedRow[],
  tabs: Set<string> | null,
): { allowed: ParsedRow[]; blocked: BlockedMonth[] } {
  if (!tabs) return { allowed: parsed, blocked: [] };
  const allowed: ParsedRow[] = [];
  const byTab = new Map<string, ParsedRow[]>();
  for (const p of parsed) {
    const tab = sheetTabForDate(p.date);
    if (tabs.has(norm(tab))) allowed.push(p);
    else byTab.set(tab, [...(byTab.get(tab) ?? []), p]);
  }
  const blocked = [...byTab.entries()].map(([tab, rows]) => {
    const dates = rows.map((r) => r.date).sort();
    const month = tab.replace(/^Agenda /, "");
    return {
      month,
      tab,
      count: rows.length,
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
      sampleIds: rows.slice(0, 5).map((r) => r.service_id),
      message: `${month}: ${rows.length} tour(s) NO importados (${dates[0]} a ${
        dates[dates.length - 1]
      }) porque no existe la pestaña '${tab}' en el Sheet. Crea la pestaña y vuelve a subir el Excel.`,
    };
  }).sort((a, b) => a.firstDate.localeCompare(b.firstDate));
  return { allowed, blocked };
}

// Filas -> plan (compartido por preview, preview_rows y confirm).
async function computePlan(
  supabase: Sb,
  inputs: RowInput[],
  tabs: Set<string> | null,
  agenda: AgendaKey,
) {
  const allParsed = toParsed(inputs);
  const { allowed, blocked } = splitByMissingTabs(allParsed, tabs);
  const existing = await loadExisting(supabase, allowed);
  const plan = buildPlan(allowed, existing, agenda);
  return { allParsed, blocked, plan };
}

// Aviso sobre la celda "Guía" original (solo formato EME): si quedó en blanco
// o se emparejó con un nombre distinto, la coordinadora ve qué ponía el Excel.
function leaderNote(src: string | null, leader: string | null): string | null {
  const s = clean(src);
  if (!s) return null;
  if (!leader) {
    return `Guía en el Excel: «${s}». Sin coincidencia única entre los tour leaders de la base de datos: queda en blanco`;
  }
  return lkey(leader) !== lkey(s) ? `Guía en el Excel: «${s}»` : null;
}

function resultOf(
  c: { plan: PlanRow[]; blocked: BlockedMonth[] },
  leaderRows: NameRow[],
) {
  return {
    rowCount: c.plan.length,
    sample: c.plan.map((
      { existingId: _e, fill: _f, source_leader: src, ...r },
    ) => ({
      ...r,
      note: [r.note, leaderNote(src, r.leaderName)].filter(Boolean).join("; ") ||
        null,
    })),
    summary: summaryOf(c.plan),
    blockedMonths: c.blocked,
    newLeaders: computeNewLeaders(c.plan, leaderRows),
  };
}

function decodeWorkbook(fileBase64: string): XLSX.WorkBook {
  const bin = atob(fileBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return XLSX.read(bytes, { type: "array", cellDates: false });
}

function sheetToRows(wb: XLSX.WorkBook, sheetName: string): Cell[][] {
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error(`La hoja '${sheetName}' no existe en el archivo.`);
  return XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: true,
    defval: null,
  }) as Cell[][];
}

// Pide a sync-google-sheets que cree las filas en el Sheet. Cada tour va al
// Sheet de su sheet_source (los nuevos de Bruselas ya se insertan con
// sheet_source = "bruselas"; sin valor => Brujas).
async function appendToSheet(serviceIds: string[]) {
  const ids = [...new Set(serviceIds)];
  const out = {
    ok: true,
    created: 0,
    existed: 0,
    skipped: false,
    failed: [] as { serviceId: string; reason: string }[],
    error: null as string | null,
  };
  if (!ids.length) return out;

  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/sync-google-sheets`;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  for (let i = 0; i < ids.length; i += 400) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          action: "append_tours",
          serviceIds: ids.slice(i, i + 400),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) {
        out.ok = false;
        out.error = data?.error ?? `HTTP ${res.status}`;
        break;
      }
      if (data.skipped) {
        out.skipped = true;
        break;
      }
      out.created += data.created ?? 0;
      out.existed += data.existed ?? 0;
      if (Array.isArray(data.failed)) out.failed.push(...data.failed);
    } catch (e) {
      out.ok = false;
      out.error = e instanceof Error ? e.message : String(e);
      break;
    }
  }
  if (out.failed.length) out.ok = false;
  return out;
}

// ─── SERVIDOR ───────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") ?? "";

    // Solo coordinadora (o la service role, para scripts internos)
    if (authHeader !== `Bearer ${serviceKey}`) {
      const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data, error } = await userClient.rpc("is_admin");
      if (error || data !== true) {
        return json(
          { error: "Solo la coordinadora puede importar tours." },
          403,
        );
      }
    }

    const supabase = createClient(url, serviceKey);
    const body = await req.json();
    const action = body.action;
    // Agenda de destino de los tours NUEVOS. Por defecto Brujas.
    // (Se llama `agenda` y no `sheet` porque confirm ya tiene un `sheet` local.)
    const agenda: AgendaKey = body.agenda === "bruselas" ? "bruselas" : "brujas";

    // ---------------- AÑADIR TOUR LEADERS (aprobados por la coordinadora) ---
    if (action === "add_leaders") {
      const list: unknown[] = Array.isArray(body.leaders) ? body.leaders : [];
      if (list.length > 50) {
        throw new Error("Demasiados tour leaders (máx. 50).");
      }

      const phoneByName = new Map<string, string>();
      const names: string[] = [];
      for (const l of list as { name?: unknown; phone?: unknown }[]) {
        const name = clean(l?.name);
        if (!name) continue;
        names.push(name);
        const phone = clean(l?.phone);
        if (phone && !phoneByName.has(norm(name))) {
          phoneByName.set(norm(name), phone);
        }
      }
      if (!names.length) throw new Error("No hay ningún nombre que añadir.");

      const before = rowsToMap(await loadRows(supabase, "tour_leaders"));
      const added = new Set(
        names.filter((n) => !before.has(norm(n))).map((n) => norm(n)),
      ).size;

      await resolveOrCreateByName(
        supabase,
        "tour_leaders",
        names,
        (name) => leaderExtra(phoneByName.get(norm(name)) ?? null),
      );
      return json({ success: true, added });
    }

    // ---------------- VISTA PREVIA DE FILAS YA EDITADAS (sin Excel) --------
    if (action === "preview_rows") {
      const inputs = sanitizeRows(body.rows);
      const tabs = await loadSheetTabs(agenda);
      const leaderRows = await loadRows(supabase, "tour_leaders");
      const c = await computePlan(supabase, inputs, tabs, agenda);
      return json({ success: true, ...resultOf(c, leaderRows) });
    }

    // ---------------- VISTA PREVIA DEL EXCEL (solo lectura) ----------------
    if (action === "preview") {
      if (!body.fileBase64) throw new Error("Se requiere 'fileBase64'.");
      const wb = decodeWorkbook(body.fileBase64);
      const sheetNames = wb.SheetNames;
      const results: Record<string, unknown> = {};
      const tabs = await loadSheetTabs(agenda);
      const leaderRows = await loadRows(supabase, "tour_leaders");
      for (const name of sheetNames) {
        try {
          const { inputs, skipped, missingColumns, format } = parseSheet(
            sheetToRows(wb, name),
            leaderRows,
          );
          const c = await computePlan(supabase, inputs, tabs, agenda);
          results[name] = {
            ...resultOf(c, leaderRows),
            rows: inputs, // lo que la interfaz deja editar
            skipped,
            missingColumns,
            format,
          };
        } catch (e) {
          results[name] = { error: e instanceof Error ? e.message : String(e) };
        }
      }
      return json({ success: true, sheetNames, results });
    }

    // ---------------- CONFIRMAR (insertar nuevos + rellenar vacíos) --------
    if (action === "confirm") {
      let inputs: RowInput[];
      let skipped: { row: number; reason: string }[] = [];
      let missingColumns: string[] = [];
      if (Array.isArray(body.rows)) {
        inputs = sanitizeRows(body.rows);
      } else {
        if (!body.fileBase64) {
          throw new Error("Se requiere 'rows' o 'fileBase64'.");
        }
        if (!body.sheetName) throw new Error("Se requiere 'sheetName'.");
        const wb = decodeWorkbook(body.fileBase64);
        const leadersForParse = await loadRows(supabase, "tour_leaders");
        ({ inputs, skipped, missingColumns } = parseSheet(
          sheetToRows(wb, body.sheetName),
          leadersForParse,
        ));
      }

      const tabs = await loadSheetTabs(agenda);
      const { allParsed, blocked, plan } = await computePlan(
        supabase,
        inputs,
        tabs,
        agenda,
      );
      const writing = plan.filter((r) => r.action !== "unchanged");

      // Crear operadores / leaders que falten, solo para filas que se escriben.
      // (La interfaz ya obliga a aprobar los tour leaders nuevos antes; esto
      // es solo la red de seguridad para llamadas directas.)
      const phoneByLeader = new Map<string, string>();
      for (const r of writing) {
        if (
          r.leaderName && r.tour_leader_phone &&
          !phoneByLeader.has(norm(r.leaderName))
        ) {
          phoneByLeader.set(norm(r.leaderName), r.tour_leader_phone);
        }
      }
      const operatorMap = writing.length
        ? await resolveOrCreateByName(
          supabase,
          "tour_operators",
          writing.map((r) => r.operatorName),
        )
        : await loadOperatorMap(supabase);
      const leaderMap = await resolveOrCreateByName(
        supabase,
        "tour_leaders",
        writing.map((r) => r.leaderName),
        (name) => leaderExtra(phoneByLeader.get(norm(name)) ?? null),
      );
      const opId = (r: PlanRow) =>
        r.operatorName ? operatorMap.get(norm(r.operatorName)) ?? null : null;
      const leaderId = (r: PlanRow) =>
        r.leaderName ? leaderMap.get(norm(r.leaderName)) ?? null : null;

      const unmatchedOperators = new Set<string>();
      for (const r of writing) {
        if (r.operatorName && !opId(r)) unmatchedOperators.add(r.operatorName);
      }

      const errors: string[] = [];
      // Meses sin pestaña en el Sheet: no son un error, solo se avisa (1 por mes)
      const warnings: string[] = blocked.map((b) => b.message);
      let inserted = 0;
      let filled = 0;

      const sheetIds: string[] = [];

      // Nuevos: ignoreDuplicates => jamás pisa un tour que ya exista.
      // Bruselas: mismos valores por defecto que su perfil en sync-google-sheets
      // (ciudad "Bruselas", sin punto de encuentro inventado, sheet_source).
      const inserts = plan.filter((r) => r.action === "insert").map((r) => ({
        service_id: r.service_id,
        date: r.date,
        start_time: r.start_time,
        period: r.timePeriod,
        pax: r.pax,
        tour_leader_phone: r.tour_leader_phone,
        city: agenda === "bruselas" ? "Bruselas" : "Brugge",
        meeting_point: agenda === "bruselas" ? null : "Bargeplein",
        ...(agenda === "bruselas" ? { sheet_source: "bruselas" } : {}),
        status: "Pendiente",
        provider_id: BESPOKE_PROVIDER_ID,
        tour_operator_id: opId(r),
        tour_leader_id: leaderId(r),
      }));
      const CHUNK = 100;
      for (let i = 0; i < inserts.length; i += CHUNK) {
        const batch = inserts.slice(i, i + CHUNK);
        const { error } = await supabase.from("tours").upsert(batch, {
          onConflict: "service_id",
          ignoreDuplicates: true,
        });
        if (error) errors.push(error.message);
        else {
          inserted += batch.length;
          sheetIds.push(...batch.map((b) => b.service_id));
        }
      }

      // Existentes: solo los campos vacíos, de 10 en 10
      const fills = plan.filter((r) => r.action === "fill");
      for (let i = 0; i < fills.length; i += 10) {
        await Promise.all(
          fills.slice(i, i + 10).map(async (r) => {
            const patch: Record<string, unknown> = {};
            for (const f of r.fill) {
              if (f === "start_time") patch.start_time = r.start_time;
              else if (f === "period") patch.period = r.timePeriod;
              else if (f === "pax") patch.pax = r.pax;
              else if (f === "tour_operator_id") {
                patch.tour_operator_id = opId(r);
              } else if (f === "tour_leader_id") {
                patch.tour_leader_id = leaderId(r);
              } else patch.tour_leader_phone = r.tour_leader_phone;
            }
            const { error } = await supabase.from("tours").update(patch).eq(
              "id",
              r.existingId!,
            );
            if (error) errors.push(`${r.service_id}: ${error.message}`);
            else {
              filled++;
              sheetIds.push(r.service_id);
            }
          }),
        );
      }

      const sheet = await appendToSheet(sheetIds);

      return json({
        success: errors.length === 0,
        inserted,
        filled,
        unchanged: plan.filter((r) => r.action === "unchanged").length,
        totalParsed: allParsed.length,
        blockedMonths: blocked,
        warnings,
        skipped,
        missingColumns,
        unmatchedOperators: [...unmatchedOperators],
        errors,
        sheet,
      });
    }

    return json({
      error:
        "Acción no válida. Usa 'preview', 'preview_rows', 'confirm' o 'add_leaders'.",
    }, 400);
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});