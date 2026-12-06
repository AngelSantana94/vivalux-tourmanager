import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// =============================================================================
// import-tour-photo
// -----------------------------------------------------------------------------
// Hermana de import-tour-document. Recibe los tours que la IA ya leyó de una
// foto/captura (hoy Gemini se llama desde el front; más adelante la lectura se
// moverá aquí como una acción más) y los valida, los muestra en vista previa y
// los guarda en `tours`.
//
// Acciones:
//   preview     -> no toca la BD. Devuelve filas aceptadas + rechazadas con
//                  motivo, y los avisos "nuevo": tour leaders que no existen
//                  (con sugerencias de nombres parecidos) y tipos de tour que
//                  nunca se han visto.
//   confirm     -> repite la validación y escribe.
//   add_leaders -> crea tour leaders (nombre + teléfono) que la coordinadora
//                  aprobó desde los avisos de la vista previa.
//
// Las ediciones de la coordinadora NO viajan aparte: el front edita los tours
// y vuelve a pedir `preview` / `confirm` con la lista ya corregida.
//
// ACCESO: solo coordinadora (rpc is_admin) o la service role key.
//
// REGLAS:
// - Proveedor fijo: Bespoke (igual que import-tour-document).
// - Se rechaza SOLO: fila vacía, sin fecha o fecha inválida.
// - Sin ID, sin tour leader o sin tipo SÍ se sube, con aviso.
// - ID: si falta (o dice "Sin ID") se genera con la MISMA regla que
//   sync-google-sheets (parseAgenda): TM-YYYYMMDD-slug(operador,8)-slug(leader,14).
//   GENERATED_ID_PREFIX, slug() y la regla de duplicados deben mantenerse
//   idénticos a los de esa edge.
// - Duplicados dentro de la misma foto (misma regla que parseAgenda):
//   generados -> sufijo -2, -3...; reales -> ID@fecha (y #n si hace falta).
// - ID real que YA existe en la BD con OTRA fecha -> se guarda como ID@fecha
//   (otro tour). Nunca se mueve la fecha de un tour existente.
// - Operador por patrón de ID (histórico marzo–septiembre):
//     BeyTours      12019-1557  (5 dígitos - 1 a 4 dígitos)
//     ExaTravel     GTE2630 / GTE2633E
//     Special Tours 429209-1    (solo 2 muestras en el histórico)
//   Sin ID reconocible pero con tipo de producto BeyTours (GRAN TOUR, DIVINA...)
//   -> BeyTours (source: "type").
// - Tour que ya existe: SOLO se rellenan campos vacíos (tipo, operador, tour
//   leader, teléfono). Nunca status, fecha, guías, pax ni punto de encuentro.
// =============================================================================

const BESPOKE_PROVIDER_ID = "be3caa85-f4f2-4d3f-b089-bc4de92dbea4";
const BESPOKE_PROVIDER_NAME = "Bespoke";
const MAX_ROWS = 200;
const GENERATED_ID_PREFIX = "TM-"; // igual que en sync-google-sheets

// Pon true SOLO si la tabla `tour_leaders` tiene la columna provider_id.
// Si la pones en true y no existe, add_leaders fallará con un error visible.
const LEADERS_HAVE_PROVIDER_ID = false;

type Sb = ReturnType<typeof createClient>;

const norm = (v: unknown): string =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

// Aquí "-" también cuenta como vacío (así se ven las celdas vacías en las capturas)
const clean = (v: unknown): string | null => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s === "" || s === "-" ? null : s;
};

// Idéntico al de sync-google-sheets
const slug = (v: unknown, max = 18): string =>
  norm(v).replace(/[^a-z0-9]+/g, "").slice(0, max).toUpperCase() || "X";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const blank = (v: unknown) => v == null || String(v).trim() === "";

// ─── FECHAS ──────────────────────────────────────────────────────────────────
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

// ─── OPERADOR ────────────────────────────────────────────────────────────────
const OPERATOR_ID_RULES: { name: string; re: RegExp }[] = [
  { name: "BeyTours", re: /^\d{5}-\d{1,4}$/ },
  { name: "ExaTravel", re: /^[A-Z]{2,3}\d{4}[A-Z]{0,2}$/ },
  { name: "Special Tours", re: /^\d{6}-\d{1,2}$/ },
];

// Productos de BeyTours vistos en el histórico (claves normalizadas con norm()).
const BEYTOURS_TOUR_TYPES = new Set([
  "gran tour",
  "gran tour b",
  "corazon",
  "corazon 10",
  "divina",
  "alma",
  "magia",
  "3 maravillas",
  "3 maravillas ii",
  "hola europa",
  "hola europa b",
  "tesoros",
  "tesoros 19",
  "maravillas",
]);

// "Gran Tour" / "CORAZÓN" -> "GRAN TOUR" / "CORAZON". Desconocidos: solo mayúsculas.
function canonicalTourType(raw: string | null): string | null {
  if (!raw) return null;
  const k = norm(raw);
  return BEYTOURS_TOUR_TYPES.has(k) ? k.toUpperCase() : raw.toUpperCase();
}

type OperatorHit = { name: string; source: "id" | "type" } | null;

function detectOperator(
  realId: string | null,
  tourType: string | null,
): OperatorHit {
  if (realId) {
    for (const rule of OPERATOR_ID_RULES) {
      if (rule.re.test(realId.toUpperCase())) {
        return { name: rule.name, source: "id" };
      }
    }
  }
  if (tourType && BEYTOURS_TOUR_TYPES.has(norm(tourType))) {
    return { name: "BeyTours", source: "type" };
  }
  return null;
}

// ─── VALIDACIÓN ──────────────────────────────────────────────────────────────
interface InTour {
  tour_type?: unknown;
  service_id?: unknown;
  guide?: unknown;
  phone?: unknown;
  date?: unknown;
}

interface Candidate {
  index: number;
  tourType: string | null;
  serviceId: string; // se ajusta después (duplicados / ID@fecha)
  generated: boolean;
  leaderName: string | null;
  phone: string | null;
  date: string;
  operator: OperatorHit;
  warnings: string[];
  idNote: string | null;
}

interface Rejected {
  index: number;
  tour_type: string | null;
  service_id: string | null;
  guide: string | null;
  phone: string | null;
  date: string | null;
  reason: string;
}

function validate(input: InTour[]): {
  candidates: Candidate[];
  rejected: Rejected[];
} {
  const candidates: Candidate[] = [];
  const rejected: Rejected[] = [];

  input.forEach((raw, index) => {
    const typeRaw = clean(raw?.tour_type);
    const rawId = clean(raw?.service_id)?.replace(/\s+/g, "") ?? null;
    const leaderName = clean(raw?.guide);
    const phone = clean(raw?.phone);
    const dateRaw = clean(raw?.date);
    const shown = {
      index,
      tour_type: typeRaw,
      service_id: rawId,
      guide: leaderName,
      phone,
      date: dateRaw,
    };

    if (!typeRaw && !rawId && !leaderName && !phone && !dateRaw) {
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

    const tourType = canonicalTourType(typeRaw);
    const generated = !rawId || /^sin\s*id$/i.test(rawId);
    const operator = detectOperator(generated ? null : rawId, tourType);

    const serviceId = generated
      ? `${GENERATED_ID_PREFIX}${date.replace(/-/g, "")}-${
        slug(operator?.name ?? null, 8)
      }-${slug(leaderName, 14)}`
      : rawId!;

    const warnings: string[] = [];
    if (generated) warnings.push("Sin ID (se genera uno)");
    else if (!OPERATOR_ID_RULES.some((r) => r.re.test(rawId!.toUpperCase()))) {
      warnings.push("ID con formato no reconocido");
    }
    if (!leaderName) warnings.push("Sin tour leader");
    if (!tourType) warnings.push("Sin tipo");

    candidates.push({
      index,
      tourType,
      serviceId,
      generated,
      leaderName,
      phone,
      date,
      operator,
      warnings,
      idNote: null,
    });
  });

  return { candidates, rejected };
}

// ─── BD ──────────────────────────────────────────────────────────────────────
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

const loadNameMap = async (supabase: Sb, table: string) =>
  rowsToMap(await loadRows(supabase, table));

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
      .from(table)
      .insert(rows)
      .select("id, name");
    if (error) throw new Error(`No pude crear en '${table}': ${error.message}`);
    for (const row of (inserted ?? []) as NameRow[]) {
      map.set(norm(row.name), row.id);
    }
  }
  return map;
}

interface ExistingTour {
  id: string;
  date: string | null;
  status: string | null;
  tour_type: string | null;
  tour_operator_id: string | null;
  tour_leader_id: string | null;
  tour_leader_phone: string | null;
}

async function findExistingByServiceId(
  supabase: Sb,
  ids: string[],
): Promise<Map<string, ExistingTour>> {
  const map = new Map<string, ExistingTour>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("tours")
      .select(
        "id, service_id, date, status, tour_type, tour_operator_id, tour_leader_id, tour_leader_phone",
      )
      .in("service_id", ids.slice(i, i + 100));
    if (error) throw new Error(`No pude leer 'tours': ${error.message}`);
    for (const r of (data ?? []) as Record<string, unknown>[]) {
      map.set(String(r.service_id), {
        id: String(r.id),
        date: (r.date as string) ?? null,
        status: (r.status as string) ?? null,
        tour_type: (r.tour_type as string) ?? null,
        tour_operator_id: (r.tour_operator_id as string) ?? null,
        tour_leader_id: (r.tour_leader_id as string) ?? null,
        tour_leader_phone: (r.tour_leader_phone as string) ?? null,
      });
    }
  }
  return map;
}

// ─── AVISOS "NUEVO" (guías y tipos que no están en la BD) ────────────────────
interface NewLeader {
  name: string;
  phone: string | null;
  rows: number[]; // índices de las filas afectadas (posición en la lista enviada)
  similar: string[]; // nombres ya existentes que se parecen (p. ej. "Kali")
}
interface NewType {
  name: string;
  rows: number[];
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
    const aInB = a.every((w) => b.includes(w));
    const bInA = b.every((w) => a.includes(w));
    if (aInB || bInA) out.push(e);
    if (out.length === 3) break;
  }
  return out;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

// ─── PLAN ────────────────────────────────────────────────────────────────────
type FillField =
  | "tour_type"
  | "tour_operator_id"
  | "tour_leader_id"
  | "tour_leader_phone";

const FILL_LABEL: Record<FillField, string> = {
  tour_type: "tipo",
  tour_operator_id: "operador",
  tour_leader_id: "tour leader",
  tour_leader_phone: "teléfono",
};

interface PlanRow extends Candidate {
  action: "insert" | "fill" | "unchanged";
  existingId: string | null;
  fill: FillField[];
  operatorId: string | null;
  leaderId: string | null;
  note: string | null;
}

async function buildPlan(
  supabase: Sb,
  tours: InTour[],
  createMissing: boolean,
): Promise<{
  rows: PlanRow[];
  rejected: Rejected[];
  newLeaders: NewLeader[];
  newTourTypes: NewType[];
}> {
  const { candidates, rejected } = validate(tours);

  // 1) IDs repetidos dentro de la foto — misma regla que parseAgenda
  const seen = new Map<string, number>();
  for (const r of candidates) {
    const base = r.serviceId;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    if (count === 0) continue;
    if (r.generated) {
      r.serviceId = `${base}-${count + 1}`;
    } else {
      const withDate = `${base}@${r.date}`;
      r.serviceId = seen.has(withDate) ? `${withDate}#${count + 1}` : withDate;
    }
    r.idNote = `ID repetido en la foto, se guarda como ${r.serviceId}`;
    seen.set(r.serviceId, 1);
  }

  // 2) Referencias existentes y tours ya guardados
  const opMap = await loadNameMap(supabase, "tour_operators");
  const leaderRows = await loadRows(supabase, "tour_leaders");
  const leaderMap = rowsToMap(leaderRows);

  const lookupIds = new Set<string>();
  for (const r of candidates) {
    lookupIds.add(r.serviceId);
    if (!r.generated) lookupIds.add(`${r.serviceId}@${r.date}`);
  }
  const existing = await findExistingByServiceId(supabase, [...lookupIds]);

  // 3) Decidir qué se hace con cada fila
  const rows: PlanRow[] = [];
  for (const r of candidates) {
    const notes: string[] = [];
    if (r.idNote) notes.push(r.idNote);

    let ex = existing.get(r.serviceId);

    // Mismo ID real, otra fecha => es OTRO tour (convención ID@fecha del Sheet).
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
    const operatorId = r.operator
      ? opMap.get(norm(r.operator.name)) ?? null
      : null;

    if (!ex) {
      rows.push({
        ...r,
        action: "insert",
        existingId: null,
        fill: [],
        operatorId,
        leaderId,
        note: notes.length ? notes.join("; ") : null,
      });
      continue;
    }

    const fill: FillField[] = [];
    if (blank(ex.tour_type) && r.tourType) fill.push("tour_type");
    if (!ex.tour_operator_id && r.operator) fill.push("tour_operator_id");
    if (!ex.tour_leader_id && r.leaderName) fill.push("tour_leader_id");
    if (blank(ex.tour_leader_phone) && r.phone) fill.push("tour_leader_phone");

    if (fill.length) {
      notes.push(`completa: ${fill.map((f) => FILL_LABEL[f]).join(", ")}`);
    }
    if (ex.status === "Inactivo") {
      notes.push("estaba Inactivo (no se reactiva)");
    }

    rows.push({
      ...r,
      action: fill.length ? "fill" : "unchanged",
      existingId: ex.id,
      fill,
      operatorId,
      leaderId,
      note: notes.length ? notes.join("; ") : null,
    });
  }

  // 4) Avisos "nuevo" (solo en la vista previa): tour leaders que no existen y
  //    tipos de tour que nunca se han visto. Solo cuentan los valores que de
  //    verdad se escribirían (filas nuevas, o campos vacíos que se rellenan).
  let newLeaders: NewLeader[] = [];
  let newTourTypes: NewType[] = [];
  if (!createMissing) {
    const byLeader = new Map<string, NewLeader>();
    const byType = new Map<string, NewType>();
    for (const r of rows) {
      const writesLeader = r.action === "insert" ||
        r.fill.includes("tour_leader_id");
      if (
        writesLeader && r.leaderName && !leaderMap.has(norm(r.leaderName))
      ) {
        const k = norm(r.leaderName);
        const cur = byLeader.get(k) ?? {
          name: r.leaderName,
          phone: null,
          rows: [],
          similar: similarNames(r.leaderName, leaderRows.map((l) => l.name)),
        };
        cur.rows.push(r.index);
        if (!cur.phone && r.phone) cur.phone = r.phone;
        byLeader.set(k, cur);
      }

      const writesType = r.action === "insert" || r.fill.includes("tour_type");
      if (writesType && r.tourType) {
        const k = norm(r.tourType);
        const cur = byType.get(k) ?? { name: r.tourType, rows: [] };
        cur.rows.push(r.index);
        byType.set(k, cur);
      }
    }
    newLeaders = [...byLeader.values()];

    // Un tipo es "conocido" si es un producto de BeyTours o si ya hay algún
    // tour guardado con ese tipo (sin distinguir mayúsculas).
    const checks = await Promise.all(
      [...byType.entries()].map(async ([k, t]) => {
        if (BEYTOURS_TOUR_TYPES.has(k)) return null;
        const { data, error } = await supabase
          .from("tours")
          .select("id")
          .ilike("tour_type", escapeLike(t.name))
          .limit(1);
        if (error) throw new Error(`No pude comprobar tipos: ${error.message}`);
        return data && data.length ? null : t;
      }),
    );
    newTourTypes = checks.filter((t): t is NewType => t !== null);
  }

  // 5) Solo al confirmar: crear operadores / tour leaders que falten, y solo
  //    para filas que de verdad se escriben.
  const writing = rows.filter((r) => r.action !== "unchanged");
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
      writing.map((r) => r.operator?.name ?? null),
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
      r.operatorId = r.operator ? ops.get(norm(r.operator.name)) ?? null : null;
      r.leaderId = r.leaderName
        ? leaders.get(norm(r.leaderName)) ?? null
        : null;
    }
  }

  rejected.sort((a, b) => a.index - b.index);
  return { rows, rejected, newLeaders, newTourTypes };
}

function toPreview(r: PlanRow) {
  return {
    index: r.index,
    tour_type: r.tourType,
    service_id: r.serviceId,
    generated: r.generated,
    leaderName: r.leaderName,
    phone: r.phone,
    date: r.date,
    operatorName: r.operator?.name ?? null,
    operatorSource: r.operator?.source ?? null,
    providerName: BESPOKE_PROVIDER_NAME,
    action: r.action,
    note: r.note,
    warnings: r.warnings,
  };
}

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

    const supabase = createClient(url, serviceKey);
    const body = await req.json();
    const action = body.action;

    // ---------------- AÑADIR TOUR LEADERS (aprobados por la coordinadora) ---
    if (action === "add_leaders") {
      const list: unknown[] = Array.isArray(body.leaders) ? body.leaders : [];
      if (list.length > 50) throw new Error("Demasiados tour leaders (máx. 50).");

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

      const before = await loadNameMap(supabase, "tour_leaders");
      const added = new Set(
        names.filter((n) => !before.has(norm(n))).map((n) => norm(n)),
      ).size;

      await resolveOrCreateByName(
        supabase,
        "tour_leaders",
        names,
        (name) => ({
          phone: phoneByName.get(norm(name)) ?? null,
          ...(LEADERS_HAVE_PROVIDER_ID
            ? { provider_id: BESPOKE_PROVIDER_ID }
            : {}),
        }),
      );
      return json({ success: true, added });
    }

    const { tours } = body;
    if (!Array.isArray(tours)) throw new Error("Se requiere 'tours' (array).");
    if (tours.length > MAX_ROWS) {
      throw new Error(
        `Demasiadas filas (${tours.length}). Máximo ${MAX_ROWS}.`,
      );
    }

    // ---------------- VISTA PREVIA (no toca la BD) -------------------------
    if (action === "preview") {
      const { rows, rejected, newLeaders, newTourTypes } = await buildPlan(
        supabase,
        tours,
        false,
      );
      return json({
        success: true,
        rows: rows.map(toPreview),
        rejected,
        newLeaders,
        newTourTypes,
        summary: {
          toInsert: rows.filter((r) => r.action === "insert").length,
          toFill: rows.filter((r) => r.action === "fill").length,
          unchanged: rows.filter((r) => r.action === "unchanged").length,
          rejected: rejected.length,
          generatedIds: rows.filter((r) => r.generated).length,
          withoutOperator: rows.filter((r) => !r.operator).length,
        },
      });
    }

    // ---------------- CONFIRMAR (escribe en tours) -------------------------
    if (action === "confirm") {
      const { rows, rejected } = await buildPlan(supabase, tours, true);
      const errors: string[] = [];
      let inserted = 0;
      let filled = 0;
      const sheetIds: string[] = [];

      const inserts = rows.filter((r) => r.action === "insert").map((r) => ({
        service_id: r.serviceId,
        date: r.date,
        tour_type: r.tourType,
        city: "Brugge",
        meeting_point: "Bargeplein",
        status: "Pendiente",
        period: "NT", // las fotos no traen hora
        provider_id: BESPOKE_PROVIDER_ID,
        tour_operator_id: r.operatorId,
        tour_leader_id: r.leaderId,
        tour_leader_phone: r.phone,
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

      for (const r of rows.filter((x) => x.action === "fill")) {
        const patch: Record<string, unknown> = {};
        for (const f of r.fill) {
          if (f === "tour_type") patch.tour_type = r.tourType;
          else if (f === "tour_operator_id") {
            patch.tour_operator_id = r.operatorId;
          } else if (f === "tour_leader_id") patch.tour_leader_id = r.leaderId;
          else patch.tour_leader_phone = r.phone;
        }
        const { error } = await supabase
          .from("tours")
          .update(patch)
          .eq("id", r.existingId!);
        if (error) errors.push(`${r.serviceId}: ${error.message}`);
        else {
          filled++;
          sheetIds.push(r.serviceId);
        }
      }

      const sheet = await appendToSheet(sheetIds);
      return json({
        success: errors.length === 0,
        inserted,
        filled,
        unchanged: rows.filter((r) => r.action === "unchanged").length,
        generatedIds: rows.filter((r) => r.generated && r.action === "insert")
          .length,
        rejected,
        errors,
        sheet,
      });
    }

    return json({
      error: "Acción no válida. Usa 'preview', 'confirm' o 'add_leaders'.",
    }, 400);
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});