import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// =============================================================================
// import-tour-pdf
// -----------------------------------------------------------------------------
// Hermana de import-tour-photo para los correos/PDF de MOSA (circuitos de varios
// días que van a la AGENDA DE BRUSELAS). La IA (Gemini) lee el PDF aquí mismo,
// con la clave en el secret GEMINI_API_KEY, así que nunca viaja al navegador.
//
// Acciones:
//   read     -> { file_base64, mime_type }: Gemini lee el PDF/imagen y devuelve
//               un tour por día YA COMPUESTO con los campos de la BD (todo
//               editable en el modal). No toca la BD.
//   preview  -> { tours, settings }: valida y simula. Devuelve filas, rechazadas,
//               qué cambiaría en los tours que ya existen y avisos de "nuevo".
//   confirm  -> repite la validación y escribe en `tours`, luego añade las filas
//               al Sheet (sync-google-sheets → append_tours con `sheet`).
//
// Las ediciones de la coordinadora no viajan aparte: el front edita los tours y
// vuelve a pedir preview / confirm con la lista corregida.
//
// ACCESO: solo coordinadora (rpc is_admin) o la service role key.
//
// SECRETS NECESARIOS: GEMINI_API_KEY   (opcional: GEMINI_MODEL, por defecto
//                                       gemini-2.5-flash)
//
// REGLAS
// - Proveedor fijo: Bespoke. Operador por defecto: MOSA (editable). Tipo por
//   defecto: "Privado" (editable). Agenda por defecto: Bruselas (o Brujas).
// - Se rechaza SOLO: fila vacía, sin fecha o fecha inválida.
// - ID: si falta se genera con la MISMA regla que sync-google-sheets
//   (TM-YYYYMMDD-slug(operador,8)-slug(guía,14)). Duplicados dentro del mismo
//   envío y "mismo ID, otra fecha" igual que import-tour-photo (ID@fecha).
// - Tour que ya existe (mismo service_id y fecha):
//     · Campos de CONTENIDO (pax, franja, ciudad, encuentro, visita, comidas,
//       transporte, notas): si están vacíos se rellenan; si tienen otro valor
//       se ACTUALIZAN, pero solo si el tour NO está bloqueado.
//     · Bloqueado = tiene guía lead o back-up asignado, o su estado es
//       Finalizado / Cancelado / Inactivo. Ahí solo se rellenan vacíos.
//     · Campos de IDENTIDAD (tipo, operador, tour leader, teléfono, agenda):
//       solo se rellenan si están vacíos. Nunca status, fecha ni guías.
//     · Un valor entrante vacío NUNCA borra uno existente.
// =============================================================================

const BESPOKE_PROVIDER_ID = "be3caa85-f4f2-4d3f-b089-bc4de92dbea4";
const BESPOKE_PROVIDER_NAME = "Bespoke";
const DEFAULT_OPERATOR = "MOSA";
const DEFAULT_TOUR_TYPE = "Privado";
const DEFAULT_LANGUAGE = "Español";
const GENERATED_ID_PREFIX = "TM-"; // igual que en sync-google-sheets
const MAX_ROWS = 60;
const MAX_FILE_BYTES = 12 * 1024 * 1024;
const ALLOWED_MIME = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
];
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.1-flash-lite";

// Pon true SOLO si la tabla `tour_leaders` tiene la columna provider_id.
const LEADERS_HAVE_PROVIDER_ID = false;

type Sb = ReturnType<typeof createClient>;
type SheetKey = "bruselas" | "brujas";
type Period = "AM" | "PM" | "NT" | "FULLDAY";

const SHEET_DEFAULTS: Record<
  SheetKey,
  { city: string; meeting: string | null }
> = {
  bruselas: { city: "Bruselas", meeting: null }, // nunca inventar un encuentro
  brujas: { city: "Brugge", meeting: "Bargeplein" },
};

// ─── UTILIDADES (idénticas a las de sync-google-sheets / import-tour-photo) ──
const norm = (v: unknown): string =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const clean = (v: unknown): string | null => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s === "" || s === "-" ? null : s;
};

// Conserva los saltos de línea (itinerarios / encuentro de varias líneas).
const cleanLines = (v: unknown): string | null => {
  const s = String(v ?? "").split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  return s === "" ? null : s;
};

const slug = (v: unknown, max = 18): string =>
  norm(v).replace(/[^a-z0-9]+/g, "").slice(0, max).toUpperCase() || "X";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const blank = (v: unknown) => v == null || String(v).trim() === "";

function isoFromParts(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) return null;
  return dt.toISOString().slice(0, 10);
}

function parseDate(v: unknown): string | null {
  const s = clean(v);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return isoFromParts(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (m) return isoFromParts(+m[3], +m[2], +m[1]);
  return null;
}

function parsePeriod(v: unknown): Period | undefined {
  const s = norm(v).replace(/[^a-z]/g, "").toUpperCase();
  if (s === "FULLDAY" || s === "FULL" || s === "DIACOMPLETO") return "FULLDAY";
  return s === "AM" || s === "PM" || s === "NT" ? s : undefined;
}

function parsePax(v: unknown): number | null {
  if (blank(v)) return null;
  const n = Math.round(Number(String(v).replace(",", ".")));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// ─── LECTURA CON GEMINI ──────────────────────────────────────────────────────
const GEMINI_PROMPT = `Eres un asistente de coordinación de tours en Bélgica. Recibes un correo (PDF o captura) de un operador (MOSA) con un itinerario de VARIOS DÍAS para un grupo. Extrae UN elemento por cada día del itinerario.

REGLAS:
- No inventes nada. Si un dato no aparece, devuélvelo como null.
- Copia los textos fielmente, en español, conservando "TBC" / "por confirmar" donde aparezca. Corrige únicamente fallos evidentes de codificación (por ejemplo "seńora" -> "señora").
- Ignora el saludo, las firmas y el texto del reenvío; solo importan los días del itinerario.
- file_code: el código de expediente que aparece en el asunto del correo (por ejemplo "FEN-26285842436G"), sin espacios, ni emojis, ni la fecha. Si no hay, null.
- total_pax: el número final de pasajeros del grupo si se indica ("Finalmente serán 44 pax"), si no null.
- date: formato YYYY-MM-DD. El año sale del encabezado de cada día.
- city: ciudad principal del día, en español y en una sola forma corta ("Bruselas", "Gante", "Brujas", "Amberes", "Lovaina y Malinas"). En el encabezado "Miércoles 3 marzo 2027 / Llegada Bruselas / 4 hrs" la ciudad es "Bruselas".
- title: título corto de la visita (máximo 8 palabras), por ejemplo "Visita Gante + Catedral de San Bavón" o "Llegada + panorámica Barrio Europeo".
- duration_text: duración tal como aparece ("4 hrs", "Disposición 8 hrs (tbc)"). duration_hours: solo el número (4, 8); null si no hay.
- pickup_time: hora de recogida como "HH:MM h" (por ejemplo "14:00 h"), o "TBC" si dice por confirmar. pickup_place: lugar de recogida tal cual (con dirección si la hay).
- pax: número de pax de ese día.
- flight: solo si hay vuelo o tren, texto breve ("VLC - BRU (VY7869) | 12:15 - 14:00 h").
- guides: el servicio de guías tal cual ("2 guías + audio", "3 guías + audio"); null si no se indica.
- stops: lista de paradas literales ("1ª parada: Bruselas + museo de chocolate (detalles tbc)"). Lista vacía si no hay.
- service: el párrafo descriptivo del servicio de ese día, completo y sin resumir, SIN repetir la línea de Drop-off.
- lunch / dinner: solo si el día menciona la comida o la cena. "Cena incluida" -> "Incluida"; "Cena incluida en el hotel" -> "Incluida (hotel)". Si no se menciona, null.
- transport: "Vehículo privado" o "Autocar" según el texto del día ("traslado en vehículo privado", "salida en autocar"); si no se indica, null.
- dropoff: lugar de drop-off tal cual (con dirección).`;

const GEMINI_SCHEMA = {
  type: "OBJECT",
  properties: {
    file_code: { type: "STRING", nullable: true },
    total_pax: { type: "INTEGER", nullable: true },
    days: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          date: { type: "STRING" },
          city: { type: "STRING", nullable: true },
          title: { type: "STRING", nullable: true },
          duration_text: { type: "STRING", nullable: true },
          duration_hours: { type: "NUMBER", nullable: true },
          pickup_time: { type: "STRING", nullable: true },
          pickup_place: { type: "STRING", nullable: true },
          pax: { type: "INTEGER", nullable: true },
          flight: { type: "STRING", nullable: true },
          guides: { type: "STRING", nullable: true },
          stops: { type: "ARRAY", items: { type: "STRING" } },
          service: { type: "STRING", nullable: true },
          lunch: { type: "STRING", nullable: true },
          dinner: { type: "STRING", nullable: true },
          transport: { type: "STRING", nullable: true },
          dropoff: { type: "STRING", nullable: true },
        },
        required: ["date"],
      },
    },
  },
  required: ["days"],
};

interface AiDay {
  date?: string;
  city?: string | null;
  title?: string | null;
  duration_text?: string | null;
  duration_hours?: number | null;
  pickup_time?: string | null;
  pickup_place?: string | null;
  pax?: number | null;
  flight?: string | null;
  guides?: string | null;
  stops?: string[] | null;
  service?: string | null;
  lunch?: string | null;
  dinner?: string | null;
  transport?: string | null;
  dropoff?: string | null;
}
interface AiResult {
  file_code?: string | null;
  total_pax?: number | null;
  days?: AiDay[];
}

async function readWithGemini(
  base64: string,
  mime: string,
): Promise<AiResult> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) {
    throw new Error("Falta el secret GEMINI_API_KEY en la edge function.");
  }
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const payload = {
    contents: [{
      role: "user",
      parts: [
        { inline_data: { mime_type: mime, data: base64 } },
        { text: GEMINI_PROMPT },
      ],
    }],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: GEMINI_SCHEMA,
    },
  };

  let lastErr = "";
  for (let i = 0; i < 3; i++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      const cand = data?.candidates?.[0];
      const text = (cand?.content?.parts ?? [])
        .map((p: { text?: string }) => p.text ?? "").join("");
      if (!text) {
        throw new Error(
          `Gemini no devolvió texto (${cand?.finishReason ?? "sin motivo"}).`,
        );
      }
      try {
        return JSON.parse(text) as AiResult;
      } catch {
        throw new Error("Gemini devolvió un JSON inválido; inténtalo de nuevo.");
      }
    }
    lastErr = `${res.status}: ${(await res.text()).slice(0, 300)}`;
    // 429 (cuota) o 5xx: se reintenta; el resto de errores no se arreglan solos.
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  throw new Error(`Error llamando a Gemini (${lastErr})`);
}

// ─── COMPOSICIÓN: lectura de la IA → tour editable ───────────────────────────
// Formas editables: es lo que ve la coordinadora y lo que vuelve a enviar.
interface InTour {
  service_id?: unknown;
  date?: unknown;
  city?: unknown;
  tour_type?: unknown;
  pax?: unknown;
  period?: unknown;
  meeting_point?: unknown;
  visita_o_tour?: unknown;
  almuerzo?: unknown;
  cena?: unknown;
  transporte?: unknown;
  contacto_transporte?: unknown;
  notes?: unknown;
  guide?: unknown;
  phone?: unknown;
}

const WEEKDAYS = [
  "DOMINGO",
  "LUNES",
  "MARTES",
  "MIÉRCOLES",
  "JUEVES",
  "VIERNES",
  "SÁBADO",
];
const MONTHS = [
  "ENERO",
  "FEBRERO",
  "MARZO",
  "ABRIL",
  "MAYO",
  "JUNIO",
  "JULIO",
  "AGOSTO",
  "SEPTIEMBRE",
  "OCTUBRE",
  "NOVIEMBRE",
  "DICIEMBRE",
];

// "MIÉRCOLES 3 DE MARZO DE 2027 – BRUSELAS" (mismo estilo que las Notas del Sheet)
function dayHeader(iso: string, city: string | null): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const head = `${WEEKDAYS[dt.getUTCDay()]} ${d} DE ${MONTHS[m - 1]} DE ${y}`;
  return city ? `${head} – ${city.toUpperCase()}` : head;
}

// ≥ 8 h => FULLDAY. Si no, por la hora de recogida (antes de las 12 => AM).
// Sin datos suficientes => NT (la coordinadora lo corrige).
function inferPeriod(hours: number | null, pickup: string | null): Period {
  if (hours != null && hours >= 8) return "FULLDAY";
  const m = pickup?.match(/(\d{1,2})\s*[:.h]\s*(\d{2})/i);
  if (m && +m[1] < 24) return +m[1] < 12 ? "AM" : "PM";
  return "NT";
}

function composeDay(
  d: AiDay,
  serviceId: string | null,
  fallbackPax: number | null,
): InTour {
  const date = parseDate(d.date) ?? clean(d.date);
  const city = clean(d.city);

  const meetingLines = [
    clean(d.pickup_time) ? `Recogida: ${clean(d.pickup_time)}` : null,
    clean(d.pickup_place) ? `Lugar: ${clean(d.pickup_place)}` : null,
  ].filter(Boolean);

  const noteLines = [
    date ? dayHeader(date, city) : null,
    clean(d.duration_text) ? `Duración: ${clean(d.duration_text)}` : null,
    clean(d.flight) ? `Vuelo: ${clean(d.flight)}` : null,
    clean(d.guides) ? `Servicio: ${clean(d.guides)}` : null,
    ...(d.stops ?? []).map((s) => clean(s)),
    cleanLines(d.service),
    clean(d.dropoff) ? `Drop-off: ${clean(d.dropoff)}` : null,
  ].filter(Boolean);

  return {
    service_id: serviceId,
    date,
    city,
    tour_type: DEFAULT_TOUR_TYPE,
    pax: d.pax ?? fallbackPax,
    period: inferPeriod(d.duration_hours ?? null, clean(d.pickup_time)),
    meeting_point: meetingLines.length ? meetingLines.join("\n") : null,
    visita_o_tour: clean(d.title),
    almuerzo: clean(d.lunch),
    cena: clean(d.dinner),
    transporte: clean(d.transport),
    contacto_transporte: null,
    notes: noteLines.length ? noteLines.join("\n") : null,
    guide: null, // el correo no trae cliente/guía acompañante
    phone: null,
  };
}

function composeTours(ai: AiResult): { file_code: string | null; tours: InTour[] } {
  const code = clean(ai.file_code)?.replace(/\s+/g, "") ?? null;
  const days = [...(ai.days ?? [])].sort((a, b) =>
    String(a.date ?? "").localeCompare(String(b.date ?? ""))
  );
  const tours = days.map((d, i) =>
    composeDay(d, code ? `${code}S${i + 1}` : null, ai.total_pax ?? null)
  );
  return { file_code: code, tours };
}

// ─── VALIDACIÓN ──────────────────────────────────────────────────────────────
interface Settings {
  operator: string | null;
  sheet: SheetKey;
  language: string;
}

function parseSettings(raw: unknown): Settings {
  const s = (raw ?? {}) as Record<string, unknown>;
  return {
    operator: clean(s.operator),
    sheet: s.sheet === "brujas" ? "brujas" : "bruselas",
    language: clean(s.language) ?? DEFAULT_LANGUAGE,
  };
}

interface Candidate {
  index: number;
  serviceId: string; // se ajusta después (duplicados / ID@fecha)
  generated: boolean;
  date: string;
  city: string | null;
  tour_type: string | null;
  pax: number | null;
  period: Period;
  meeting_point: string | null;
  visita_o_tour: string | null;
  almuerzo: string | null;
  cena: string | null;
  transporte: string | null;
  contacto_transporte: string | null;
  notes: string | null;
  leaderName: string | null;
  phone: string | null;
  warnings: string[];
  idNote: string | null;
}

interface Rejected {
  index: number;
  service_id: string | null;
  date: string | null;
  city: string | null;
  reason: string;
}

function validate(input: InTour[], settings: Settings) {
  const candidates: Candidate[] = [];
  const rejected: Rejected[] = [];
  const defaults = SHEET_DEFAULTS[settings.sheet];

  input.forEach((raw, index) => {
    const rawId = clean(raw?.service_id)?.replace(/\s+/g, "") ?? null;
    const dateRaw = clean(raw?.date);
    const city = clean(raw?.city);
    const leaderName = clean(raw?.guide);
    const phone = clean(raw?.phone);
    const meeting = cleanLines(raw?.meeting_point);
    const notes = cleanLines(raw?.notes);
    const visit = cleanLines(raw?.visita_o_tour);
    const shown = { index, service_id: rawId, date: dateRaw, city };

    const nothing = !rawId && !dateRaw && !city && !leaderName && !phone &&
      !meeting && !notes && !visit && blank(raw?.pax);
    if (nothing) {
      rejected.push({ ...shown, reason: "Fila vacía" });
      return;
    }

    const date = parseDate(dateRaw);
    if (!date) {
      rejected.push({
        ...shown,
        reason: dateRaw ? `Fecha inválida (${dateRaw})` : "Sin fecha",
      });
      return;
    }

    const generated = !rawId || /^sin\s*id$/i.test(rawId);
    const serviceId = generated
      ? `${GENERATED_ID_PREFIX}${date.replace(/-/g, "")}-${
        slug(settings.operator, 8)
      }-${slug(leaderName, 14)}`
      : rawId!;

    const pax = parsePax(raw?.pax);
    const periodRaw = clean(raw?.period);
    const period = parsePeriod(periodRaw) ?? "NT";

    const warnings: string[] = [];
    if (generated) warnings.push("Sin ID (se genera uno)");
    if (pax == null) warnings.push("Sin pax");
    if (periodRaw && !parsePeriod(periodRaw)) {
      warnings.push(`Franja no válida (${periodRaw}): se usa NT`);
    } else if (period === "NT") warnings.push("Franja sin definir (NT)");

    candidates.push({
      index,
      serviceId,
      generated,
      date,
      city: city ?? defaults.city,
      tour_type: clean(raw?.tour_type),
      pax,
      period,
      meeting_point: meeting ?? defaults.meeting,
      visita_o_tour: visit,
      almuerzo: cleanLines(raw?.almuerzo),
      cena: cleanLines(raw?.cena),
      transporte: cleanLines(raw?.transporte),
      contacto_transporte: cleanLines(raw?.contacto_transporte),
      notes,
      leaderName,
      phone,
      warnings,
      idNote: null,
    });
  });

  return { candidates, rejected };
}

// ─── BD ──────────────────────────────────────────────────────────────────────
type NameRow = { id: string; name: string };

async function loadNameMap(supabase: Sb, table: string) {
  const { data, error } = await supabase.from(table).select("id, name");
  if (error) throw new Error(`No pude leer '${table}': ${error.message}`);
  const map = new Map<string, string>();
  for (const row of (data ?? []) as NameRow[]) map.set(norm(row.name), row.id);
  return map;
}

async function resolveOrCreateByName(
  supabase: Sb,
  table: string,
  names: (string | null)[],
  extraForInsert?: (name: string) => Record<string, unknown>,
): Promise<Map<string, string>> {
  const map = await loadNameMap(supabase, table);
  const missing = [...new Set(names.filter((n): n is string => !!n))].filter(
    (n) => !map.has(norm(n)),
  );
  if (missing.length) {
    const rows = missing.map((n) => ({
      id: crypto.randomUUID(),
      name: n,
      ...(extraForInsert ? extraForInsert(n) : {}),
    }));
    const { data: inserted, error } = await supabase
      .from(table).insert(rows).select("id, name");
    if (error) throw new Error(`No pude crear en '${table}': ${error.message}`);
    for (const row of (inserted ?? []) as NameRow[]) {
      map.set(norm(row.name), row.id);
    }
  }
  return map;
}

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const EXISTING_COLUMNS = [
  "id",
  "service_id",
  "date",
  "status",
  "tour_type",
  "tour_operator_id",
  "tour_leader_id",
  "tour_leader_phone",
  "sheet_source",
  "pax",
  "period",
  "city",
  "meeting_point",
  "visita_o_tour",
  "almuerzo",
  "cena",
  "transporte",
  "contacto_transporte",
  "notes",
  "guide_lead_id",
  "backup_1_id",
  "backup_2_id",
  "backup_3_id",
].join(", ");

async function findExistingByServiceId(
  supabase: Sb,
  ids: string[],
): Promise<Map<string, Row>> {
  const map = new Map<string, Row>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("tours").select(EXISTING_COLUMNS)
      .in("service_id", ids.slice(i, i + 100));
    if (error) throw new Error(`No pude leer 'tours': ${error.message}`);
    for (const r of (data ?? []) as unknown as Row[]) {
      map.set(String(r.service_id), r);
    }
  }
  return map;
}

// ─── PLAN ────────────────────────────────────────────────────────────────────
type ContentField =
  | "pax"
  | "period"
  | "city"
  | "meeting_point"
  | "visita_o_tour"
  | "almuerzo"
  | "cena"
  | "transporte"
  | "contacto_transporte"
  | "notes";

// Se rellenan si están vacíos y se ACTUALIZAN si el tour no está bloqueado.
const CONTENT_FIELDS: ContentField[] = [
  "pax",
  "period",
  "city",
  "meeting_point",
  "visita_o_tour",
  "almuerzo",
  "cena",
  "transporte",
  "contacto_transporte",
  "notes",
];

const FIELD_LABEL: Record<string, string> = {
  pax: "pax",
  period: "franja",
  city: "ciudad",
  meeting_point: "encuentro",
  visita_o_tour: "visita",
  almuerzo: "almuerzo",
  cena: "cena",
  transporte: "transporte",
  contacto_transporte: "contacto transporte",
  notes: "notas",
  tour_type: "tipo",
  tour_operator_id: "operador",
  tour_leader_id: "tour leader",
  tour_leader_phone: "teléfono",
  sheet_source: "agenda",
};

const LOCKED_STATUS = ["Finalizado", "Cancelado", "Inactivo"];

interface Change {
  field: string;
  label: string;
  kind: "fill" | "update";
  from: unknown;
  to: unknown;
}

interface PlanRow extends Candidate {
  action: "insert" | "update" | "fill" | "unchanged";
  existingId: string | null;
  changes: Change[];
  operatorId: string | null;
  leaderId: string | null;
  note: string | null;
}

// "Sin dato" a efectos de comparar: la franja NT y el pax 0 cuentan como vacío.
const isEmptyValue = (f: string, v: unknown) =>
  f === "period" ? blank(v) || v === "NT" : f === "pax" ? !v : blank(v);

const sameValue = (a: unknown, b: unknown) =>
  typeof a === "number" || typeof b === "number"
    ? Number(a) === Number(b)
    : String(a ?? "").replace(/\s+/g, " ").trim() ===
      String(b ?? "").replace(/\s+/g, " ").trim();

async function buildPlan(
  supabase: Sb,
  tours: InTour[],
  settings: Settings,
  createMissing: boolean,
) {
  const { candidates, rejected } = validate(tours, settings);

  // 1) IDs repetidos dentro del envío — misma regla que parseAgenda
  const seen = new Map<string, number>();
  for (const r of candidates) {
    const base = r.serviceId;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    if (count === 0) continue;
    if (r.generated) r.serviceId = `${base}-${count + 1}`;
    else {
      const withDate = `${base}@${r.date}`;
      r.serviceId = seen.has(withDate) ? `${withDate}#${count + 1}` : withDate;
    }
    r.idNote = `ID repetido en el envío, se guarda como ${r.serviceId}`;
    seen.set(r.serviceId, 1);
  }

  // 2) Referencias y tours ya guardados
  const opMap = await loadNameMap(supabase, "tour_operators");
  const leaderMap = await loadNameMap(supabase, "tour_leaders");
  const lookup = new Set<string>();
  for (const r of candidates) {
    lookup.add(r.serviceId);
    if (!r.generated) lookup.add(`${r.serviceId}@${r.date}`);
  }
  const existing = await findExistingByServiceId(supabase, [...lookup]);

  const operatorName = settings.operator;
  const operatorId = operatorName ? opMap.get(norm(operatorName)) ?? null : null;

  // 3) Qué se hace con cada fila
  const rows: PlanRow[] = [];
  for (const r of candidates) {
    const notes: string[] = [];
    if (r.idNote) notes.push(r.idNote);

    let ex = existing.get(r.serviceId);
    if (ex && !r.generated && ex.date !== r.date) {
      const alt = `${r.serviceId}@${r.date}`;
      notes.push(
        `el ID ${r.serviceId} ya existe con fecha ${ex.date}: se guarda como ${alt}`,
      );
      r.serviceId = alt;
      ex = existing.get(alt);
    }

    const leaderId = r.leaderName
      ? leaderMap.get(norm(r.leaderName)) ?? null
      : null;

    if (!ex) {
      rows.push({
        ...r,
        action: "insert",
        existingId: null,
        changes: [],
        operatorId,
        leaderId,
        note: notes.length ? notes.join("; ") : null,
      });
      continue;
    }

    const locked = LOCKED_STATUS.includes(String(ex.status)) ||
      [ex.guide_lead_id, ex.backup_1_id, ex.backup_2_id, ex.backup_3_id]
        .some(Boolean);
    const changes: Change[] = [];
    let skipped = 0;

    for (const f of CONTENT_FIELDS) {
      const inc = r[f];
      if (isEmptyValue(f, inc)) continue; // lo vacío nunca borra
      const cur = ex[f];
      if (isEmptyValue(f, cur)) {
        changes.push({
          field: f,
          label: FIELD_LABEL[f],
          kind: "fill",
          from: null,
          to: inc,
        });
      } else if (!sameValue(cur, inc)) {
        if (locked) skipped++;
        else {
          changes.push({
            field: f,
            label: FIELD_LABEL[f],
            kind: "update",
            from: cur,
            to: inc,
          });
        }
      }
    }

    // Identidad: solo si está vacío.
    const fillIdentity = (field: string, to: unknown) =>
      changes.push({
        field,
        label: FIELD_LABEL[field],
        kind: "fill",
        from: null,
        to,
      });
    if (blank(ex.tour_type) && r.tour_type) fillIdentity("tour_type", r.tour_type);
    if (!ex.tour_operator_id && operatorName) {
      fillIdentity("tour_operator_id", operatorName);
    }
    if (!ex.tour_leader_id && r.leaderName) {
      fillIdentity("tour_leader_id", r.leaderName);
    }
    if (blank(ex.tour_leader_phone) && r.phone) {
      fillIdentity("tour_leader_phone", r.phone);
    }
    if (!ex.sheet_source) fillIdentity("sheet_source", settings.sheet);
    else if (ex.sheet_source !== settings.sheet) {
      notes.push(
        `ya está en Agenda ${
          ex.sheet_source === "bruselas" ? "Bruselas" : "Brujas"
        }: no se mueve`,
      );
    }

    if (locked && skipped) {
      notes.push(
        `${
          LOCKED_STATUS.includes(String(ex.status))
            ? `estado ${ex.status}`
            : "ya tiene guía asignado"
        }: ${skipped} campo${skipped !== 1 ? "s" : ""} distinto${
          skipped !== 1 ? "s" : ""
        } sin tocar`,
      );
    }

    rows.push({
      ...r,
      action: !changes.length
        ? "unchanged"
        : changes.some((c) => c.kind === "update")
        ? "update"
        : "fill",
      existingId: ex.id,
      changes,
      operatorId,
      leaderId,
      note: notes.length ? notes.join("; ") : null,
    });
  }

  // 4) Avisos de "nuevo" y, solo al confirmar, creación de lo que falte
  const writing = rows.filter((r) => r.action !== "unchanged");
  const newLeaders = [
    ...new Set(
      writing
        .filter((r) => r.leaderName && !leaderMap.has(norm(r.leaderName)))
        .map((r) => r.leaderName as string),
    ),
  ];
  const newOperator = !!operatorName && !opMap.has(norm(operatorName)) &&
    writing.length > 0;

  if (createMissing && writing.length) {
    const phoneByLeader = new Map<string, string>();
    for (const r of writing) {
      if (r.leaderName && r.phone && !phoneByLeader.has(norm(r.leaderName))) {
        phoneByLeader.set(norm(r.leaderName), r.phone);
      }
    }
    const ops = await resolveOrCreateByName(
      supabase,
      "tour_operators",
      [operatorName],
    );
    const leaders = await resolveOrCreateByName(
      supabase,
      "tour_leaders",
      writing.map((r) => r.leaderName),
      (name) => ({
        phone: phoneByLeader.get(norm(name)) ?? null,
        ...(LEADERS_HAVE_PROVIDER_ID ? { provider_id: BESPOKE_PROVIDER_ID } : {}),
      }),
    );
    for (const r of writing) {
      r.operatorId = operatorName ? ops.get(norm(operatorName)) ?? null : null;
      r.leaderId = r.leaderName
        ? leaders.get(norm(r.leaderName)) ?? null
        : null;
    }
  }

  rejected.sort((a, b) => a.index - b.index);
  return { rows, rejected, newLeaders, newOperator };
}

function toPreview(r: PlanRow, operatorName: string | null) {
  return {
    index: r.index,
    service_id: r.serviceId,
    generated: r.generated,
    date: r.date,
    city: r.city,
    tour_type: r.tour_type,
    pax: r.pax,
    period: r.period,
    meeting_point: r.meeting_point,
    visita_o_tour: r.visita_o_tour,
    almuerzo: r.almuerzo,
    cena: r.cena,
    transporte: r.transporte,
    notes: r.notes,
    leaderName: r.leaderName,
    phone: r.phone,
    operatorName,
    providerName: BESPOKE_PROVIDER_NAME,
    action: r.action,
    changes: r.changes,
    note: r.note,
    warnings: r.warnings,
  };
}

// Valor que se escribe en la BD para un campo de un cambio.
function dbValue(r: PlanRow, field: string, settings: Settings): unknown {
  switch (field) {
    case "tour_operator_id":
      return r.operatorId;
    case "tour_leader_id":
      return r.leaderId;
    case "tour_leader_phone":
      return r.phone;
    case "sheet_source":
      return settings.sheet;
    default:
      return (r as unknown as Row)[field];
  }
}

async function appendToSheet(serviceIds: string[], sheet: SheetKey) {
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
        // `sheet` es el campo que lee append_tours (los tours ya llevan su
        // sheet_source desde el insert, esto es el respaldo).
        body: JSON.stringify({
          action: "append_tours",
          serviceIds: ids.slice(i, i + 400),
          sheet,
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

// ─── SERVIDOR ────────────────────────────────────────────────────────────────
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
        return json({ error: "Solo la coordinadora puede importar tours." }, 403);
      }
    }

    const body = await req.json();
    const action = body.action;

    // ---------------- LEER (Gemini) — no toca la BD --------------------------
    if (action === "read") {
      const mime = String(body.mime_type ?? "");
      const b64 = String(body.file_base64 ?? "").replace(/^data:[^,]*,/, "");
      if (!ALLOWED_MIME.includes(mime)) {
        throw new Error("Formato no admitido. Usa PDF, PNG, JPG o WEBP.");
      }
      if (!b64) throw new Error("No llegó ningún archivo.");
      if (b64.length * 0.75 > MAX_FILE_BYTES) {
        throw new Error("El archivo es demasiado grande (máx. 12 MB).");
      }

      const ai = await readWithGemini(b64, mime);
      const { file_code, tours } = composeTours(ai);
      if (!tours.length) {
        throw new Error(
          "La IA no encontró ningún día en el documento. Prueba con otro archivo o añade los días a mano.",
        );
      }
      return json({
        success: true,
        file_code,
        total_pax: ai.total_pax ?? null,
        tours,
        model: GEMINI_MODEL,
      });
    }

    if (action !== "preview" && action !== "confirm") {
      return json({
        error: "Acción no válida. Usa 'read', 'preview' o 'confirm'.",
      }, 400);
    }

    const { tours } = body;
    if (!Array.isArray(tours)) throw new Error("Se requiere 'tours' (array).");
    if (tours.length > MAX_ROWS) {
      throw new Error(`Demasiadas filas (${tours.length}). Máximo ${MAX_ROWS}.`);
    }
    const settings = parseSettings(body.settings);
    const supabase = createClient(url, serviceKey);

    // ---------------- VISTA PREVIA (no toca la BD) ---------------------------
    if (action === "preview") {
      const { rows, rejected, newLeaders, newOperator } = await buildPlan(
        supabase,
        tours,
        settings,
        false,
      );
      return json({
        success: true,
        rows: rows.map((r) => toPreview(r, settings.operator)),
        rejected,
        newLeaders,
        newOperator,
        summary: {
          toInsert: rows.filter((r) => r.action === "insert").length,
          toUpdate: rows.filter((r) => r.action === "update").length,
          toFill: rows.filter((r) => r.action === "fill").length,
          unchanged: rows.filter((r) => r.action === "unchanged").length,
          rejected: rejected.length,
          generatedIds: rows.filter((r) => r.generated).length,
        },
      });
    }

    // ---------------- CONFIRMAR (escribe en tours) ---------------------------
    const { rows, rejected } = await buildPlan(supabase, tours, settings, true);
    const errors: string[] = [];
    let inserted = 0;
    let updated = 0;
    let filled = 0;
    const sheetIds: string[] = [];

    const inserts = rows.filter((r) => r.action === "insert").map((r) => ({
      service_id: r.serviceId,
      date: r.date,
      tour_type: r.tour_type,
      city: r.city,
      meeting_point: r.meeting_point,
      status: "Pendiente",
      period: r.period,
      pax: r.pax,
      language: settings.language,
      sheet_source: settings.sheet,
      visita_o_tour: r.visita_o_tour,
      almuerzo: r.almuerzo,
      cena: r.cena,
      transporte: r.transporte,
      contacto_transporte: r.contacto_transporte,
      notes: r.notes,
      provider_id: BESPOKE_PROVIDER_ID,
      tour_operator_id: r.operatorId,
      tour_leader_id: r.leaderId,
      tour_leader_phone: r.phone,
      guide_lead_id: null,
      backup_1_id: null,
      backup_2_id: null,
    }));

    const CHUNK = 100;
    for (let i = 0; i < inserts.length; i += CHUNK) {
      const batch = inserts.slice(i, i + CHUNK);
      const { error } = await supabase.from("tours").insert(batch);
      if (error) errors.push(error.message);
      else {
        inserted += batch.length;
        sheetIds.push(...batch.map((b) => b.service_id));
      }
    }

    for (const r of rows.filter((x) => x.action === "update" || x.action === "fill")) {
      const patch: Record<string, unknown> = {};
      for (const c of r.changes) patch[c.field] = dbValue(r, c.field, settings);
      const { error } = await supabase
        .from("tours").update(patch).eq("id", r.existingId!);
      if (error) errors.push(`${r.serviceId}: ${error.message}`);
      else {
        if (r.action === "update") updated++;
        else filled++;
        sheetIds.push(r.serviceId);
      }
    }

    const sheet = await appendToSheet(sheetIds, settings.sheet);
    return json({
      success: errors.length === 0,
      inserted,
      updated,
      filled,
      unchanged: rows.filter((r) => r.action === "unchanged").length,
      rejected,
      errors,
      sheet,
    });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});