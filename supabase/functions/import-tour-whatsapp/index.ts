// ═══════════════════════════════════════════════════════════════════════════
// import-tour-whatsapp
// Convierte el texto de WhatsApp de Visolume en tours de la BD y pide a
// sync-google-sheets-visolume que cree sus filas en el Sheet (append_tours).
//
//   POST { action: "preview", text, year? }  → qué se haría (no escribe nada)
//   POST { action: "confirm", text, year? }  → lo hace
//
// Reglas de escritura (la coordinadora manda):
//  · Tour nuevo  → se inserta con estado 'Pendiente' (pasa a Confirmado cuando
//    confirman los guías).
//  · Tour que ya existe → SOLO se rellenan campos vacíos (pax, TL, operador,
//    hora, notas, periodo). Nunca se pisa nada ni se toca guías, estado, etc.
//    Si el WhatsApp dice algo distinto a lo que ya hay, se muestra en
//    `differs` pero no se cambia.
//  · Repetir el mismo mensaje es seguro: no duplica nada.
//
// Acceso: solo coordinadora (rpc is_admin) o la service role key.
//
// Secrets: los de siempre + VISOLUME_SYNC_SECRET y VISOLUME_SPREADSHEET_ID
// (los mismos que usa sync-google-sheets-visolume, para llamarla).
// ═══════════════════════════════════════════════════════════════════════════
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  chunkArray,
  corsHeaders,
  type Db,
  fetchAllPaged,
  json,
  norm,
  resolveOrCreateByName,
  todayInBrussels,
} from "../_shared/sheet-core.ts";
import { getVisolumeProviderId } from "../_shared/visolume-provider.ts";
import {
  type AssignedTour,
  assignIds,
  type ExistingTour,
  parseWhatsApp,
} from "./parser.ts";

const MAX_TEXT = 30000;
const DEFAULT_STATUS = "Pendiente";

type Row = Record<string, any>;

interface PlanRow {
  index: number;
  date: string;
  service_id: string;
  generated: boolean;
  tour_type: string;
  operator: string | null;
  leader: string | null;
  pax: number | null;
  period: string | null;
  arrival: string | null;
  notes: string | null;
  action: "insert" | "fill" | "unchanged" | "conflict";
  fillFields: string[];
  differs: { field: string; db: unknown; whatsapp: unknown }[];
  assumptions: string[];
  note?: string;
  // Internos (no se devuelven al cliente)
  _insert?: Row;
  _patch?: Row;
}

const isBlank = (v: unknown) => v == null || String(v).trim() === "";

type Override = {
  date?: string;
  tour_type?: string;
  operator?: string | null;
  period?: string | null;
  arrival?: string | null;
  pax?: number | null;
  leader?: string | null;
  leader_phone?: string | null;
  notes?: string | null;
};

const str = (v: unknown, max: number): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};

// Valida lo que manda el cliente: nunca se fía de él.
function sanitizeOverrides(raw: unknown): Map<number, Override> {
  const out = new Map<number, Override>();
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 1 || !v || typeof v !== "object") {
      continue;
    }
    const o = v as Record<string, unknown>;
    const c: Override = {};
    if ("date" in o) {
      if (
        typeof o.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) ||
        Number.isNaN(Date.parse(o.date))
      ) throw new Error(`Fila ${idx}: fecha no válida.`);
      c.date = o.date;
    }
    if ("tour_type" in o) {
      const s = str(o.tour_type, 100);
      if (!s) {
        throw new Error(`Fila ${idx}: el tipo de tour no puede estar vacío.`);
      }
      c.tour_type = s;
    }
    if ("operator" in o) c.operator = str(o.operator, 100);
    if ("leader" in o) c.leader = str(o.leader, 100);
    if ("leader_phone" in o) c.leader_phone = str(o.leader_phone, 40);
    if ("notes" in o) c.notes = str(o.notes, 2000);
    if ("period" in o) {
      const p = str(o.period, 2)?.toUpperCase() ?? null;
      if (p !== null && !["AM", "PM", "NT"].includes(p)) {
        throw new Error(`Fila ${idx}: periodo no válido.`);
      }
      c.period = p;
    }
    if ("arrival" in o) {
      const a = str(o.arrival, 5);
      if (a !== null && !/^\d{2}:\d{2}$/.test(a)) {
        throw new Error(`Fila ${idx}: hora no válida.`);
      }
      c.arrival = a;
    }
    if ("pax" in o) {
      const p = o.pax;
      if (p === null) c.pax = null;
      else if (
        Number.isInteger(p) && (p as number) >= 0 && (p as number) <= 999
      ) {
        c.pax = p as number;
      } else throw new Error(`Fila ${idx}: pax no válidos.`);
    }
    out.set(idx, c);
  }
  return out;
}

// Aplica las ediciones sobre los tours parseados (index = posición + 1).
function applyOverrides(tours: any[], ov: Map<number, Override>) {
  for (const [idx, o] of ov) {
    const t = tours[idx - 1];
    if (!t) {
      throw new Error(`Hay una edición para la fila ${idx}, que no existe.`);
    }
    if (o.date !== undefined) t.date = o.date;
    if (o.tour_type !== undefined) t.tour_type = o.tour_type;
    if (o.operator !== undefined) t.operator = o.operator;
    if (o.leader !== undefined) t.leader = o.leader;
    if (o.period !== undefined) t.period = o.period;
    if (o.arrival !== undefined) t.arrival = o.arrival;
    if (o.pax !== undefined) t.pax = o.pax;
    if (o.notes !== undefined) t.notes = o.notes ? [o.notes] : []; // en el parser es string[]
  }
}

async function lookupByName(
  supabase: Db,
  table: string,
  names: (string | null)[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!names.some(Boolean)) return map;
  const { data, error } = await supabase.from(table).select("id, name");
  if (error) throw new Error(`No pude leer '${table}': ${error.message}`);
  for (const r of (data ?? []) as unknown as { id: string; name: string }[]) {
    map.set(norm(r.name), r.id);
  }
  return map;
}

async function buildPlan(
  supabase: Db,
  text: string,
  year: number,
  write: boolean,
  overrides: Map<number, Override>,
) {
  const parsed = parseWhatsApp(text, year);
  if (!parsed.tours.length) {
    throw new Error(
      "No encontré ningún tour en el texto (esperaba fechas dd/mm y líneas que empiezan por 🔹).",
    );
  }
  applyOverrides(parsed.tours, overrides);

  const providerId = await getVisolumeProviderId(supabase, write);
  const dates = [...new Set(parsed.tours.map((t) => t.date))];

  // Lo que ya hay en la BD esos días (de cualquier proveedor, para no chocar IDs)
  const existingRows = await fetchAllPaged(
    (a, b) =>
      supabase.from("tours")
        .select(
          "service_id, date, tour_type, period, provider_id, pax, tour_leader_id, tour_operator_id, notes, arrival_time, tour_leader_phone",
        )
        .in("date", dates)
        .order("service_id")
        .range(a, b),
    "tours",
  ) as Row[];

  const assigned: AssignedTour[] = assignIds(
    parsed.tours,
    existingRows as unknown as ExistingTour[],
    providerId,
  );

  // Los índices de la vista previa son posiciones sobre `assigned`: si el orden
  // no coincide con el de `parsed.tours`, no se aplica nada.
  if (
    overrides.size &&
    (assigned.length !== parsed.tours.length ||
      !assigned.every((a, i) =>
        a.tour === parsed.tours[i] ||
        (a.tour.date === parsed.tours[i].date &&
          a.tour.tour_type === parsed.tours[i].tour_type)
      ))
  ) {
    throw new Error(
      "No puedo aplicar las ediciones porque el orden de los tours cambió. Vuelve a pulsar Revisar.",
    );
  }

  const phoneByIndex = (i: number) =>
    overrides.get(i + 1)?.leader_phone ?? null;
  const phoneByLeader = new Map<string, string>();
  assigned.forEach((a, i) => {
    const p = phoneByIndex(i);
    if (a.tour.leader && p) phoneByLeader.set(norm(a.tour.leader), p);
  });

  // IDs nuevos que ya existen en otro día u otro proveedor → conflicto
  const newIds = assigned.filter((a) => !a.matched).map((a) => a.service_id);
  const clash = new Map<string, Row>();
  for (const batch of chunkArray(newIds, 100)) {
    const { data, error } = await supabase
      .from("tours").select("service_id, date, provider_id")
      .in("service_id", batch);
    if (error) throw new Error(`No pude comprobar IDs: ${error.message}`);
    for (const r of (data ?? []) as Row[]) clash.set(r.service_id, r);
  }

  // Operadores y TL (en la vista previa solo se buscan; al confirmar se crean)
  const opNames = assigned.map((a) => a.tour.operator);
  const tlNames = assigned.map((a) => a.tour.leader);
  const operatorMap = write
    ? await resolveOrCreateByName(supabase, "tour_operators", "name", opNames)
    : await lookupByName(supabase, "tour_operators", opNames);
  const leaderMap = write
    ? await resolveOrCreateByName(
      supabase,
      "tour_leaders",
      "name",
      tlNames,
      (name) => ({ phone: phoneByLeader.get(norm(name)) ?? null }),
    )
    : await lookupByName(supabase, "tour_leaders", tlNames);
  const opId = (n: string | null) =>
    n ? operatorMap.get(norm(n)) ?? null : null;
  const tlId = (n: string | null) => n ? leaderMap.get(norm(n)) ?? null : null;

  const rows: PlanRow[] = assigned.map((a, i) => {
    const t = a.tour;
    const notes = t.notes.length ? t.notes.join(" | ") : null;
    const phone = phoneByIndex(i);
    const base: PlanRow = {
      index: i + 1,
      date: t.date,
      service_id: a.service_id,
      generated: a.generated,
      tour_type: t.tour_type,
      operator: t.operator,
      leader: t.leader,
      pax: t.pax,
      period: t.period,
      arrival: t.arrival,
      notes,
      action: "unchanged",
      fillFields: [],
      differs: [],
      assumptions: t.assumptions,
    };

    // ── Nuevo ────────────────────────────────────────────────────────────
    if (!a.matched) {
      const c = clash.get(a.service_id);
      if (c) {
        return {
          ...base,
          action: "conflict",
          note: `el ID ${a.service_id} ya existe (${c.date}${
            c.provider_id === providerId ? "" : ", otro proveedor"
          }); no se crea`,
        };
      }
      const insert: Row = {
        service_id: a.service_id,
        date: t.date,
        tour_type: t.tour_type,
        city: t.city,
        meeting_point: t.meeting_point,
        status: DEFAULT_STATUS,
        pax: t.pax,
        notes,
        tour_operator_id: opId(t.operator),
        tour_leader_id: tlId(t.leader),
        ...(phone ? { tour_leader_phone: phone } : {}),
        provider_id: providerId,
        period: t.period ?? "NT",
        ...(t.arrival ? { arrival_time: t.arrival } : {}),
      };
      return { ...base, action: "insert", _insert: insert };
    }

    // ── Ya existe: solo rellenar huecos ──────────────────────────────────
    const db = existingRows.find((r) => r.service_id === a.service_id) ?? {};
    const patch: Row = {};
    const differs: PlanRow["differs"] = [];

    const consider = (
      field: string,
      wa: unknown,
      dbVal: unknown,
      dbIsBlank = isBlank(dbVal),
    ) => {
      if (wa == null || wa === "") return;
      if (dbIsBlank) patch[field] = wa;
      else if (String(dbVal) !== String(wa)) {
        differs.push({ field, db: dbVal, whatsapp: wa });
      }
    };
    consider("pax", t.pax, db.pax);
    consider("arrival_time", t.arrival, db.arrival_time);
    consider("notes", notes, db.notes);
    consider("tour_operator_id", opId(t.operator), db.tour_operator_id);
    consider("tour_leader_id", tlId(t.leader), db.tour_leader_id);
    if (isBlank(db.tour_leader_id) || db.tour_leader_id === tlId(t.leader)) {
      consider("tour_leader_phone", phone, db.tour_leader_phone);
    }
    // 'NT' = sin definir: un periodo explícito del mensaje lo puede rellenar
    consider(
      "period",
      t.period,
      db.period,
      isBlank(db.period) || db.period === "NT",
    );

    // La nota larga del WhatsApp no cuenta como "diferencia" si ya hay notas
    const realDiffs = differs.filter((d) => d.field !== "notes");
    return {
      ...base,
      action: Object.keys(patch).length ? "fill" : "unchanged",
      fillFields: Object.keys(patch),
      differs: realDiffs,
      _patch: patch,
    };
  });

  const today = todayInBrussels();
  const past = dates.filter((d) => d < today);
  const warnings: string[] = [];
  if (past.length) {
    warnings.push(
      `Hay fechas ya pasadas (${
        past.join(", ")
      }). Si el año no es el correcto, envía "year" en la petición.`,
    );
  }
  if (parsed.ignored.length) {
    warnings.push(
      `${parsed.ignored.length} línea(s) ignorada(s) fuera de un tour.`,
    );
  }

  return { rows, ignored: parsed.ignored, warnings, providerId };
}

const publicRow = (r: PlanRow) => {
  const { _insert: _i, _patch: _p, ...rest } = r;
  return rest;
};

const summarize = (rows: PlanRow[]) => ({
  toInsert: rows.filter((r) => r.action === "insert").length,
  toFill: rows.filter((r) => r.action === "fill").length,
  unchanged: rows.filter((r) => r.action === "unchanged").length,
  conflicts: rows.filter((r) => r.action === "conflict").length,
  generatedIds: rows.filter((r) => r.generated && r.action === "insert").length,
  withDifferences: rows.filter((r) => r.differs.length).length,
});

// Pide a la edge de Visolume que cree en el Sheet las filas que falten.
async function appendToSheet(serviceIds: string[]) {
  if (!serviceIds.length) return { skipped: true, reason: "nada que añadir" };
  const url = `${
    Deno.env.get("SUPABASE_URL")
  }/functions/v1/sync-google-sheets-visolume`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
  };
  const secret = Deno.env.get("VISOLUME_SYNC_SECRET");
  if (secret) headers["x-sync-secret"] = secret;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "append_tours", serviceIds }),
    });
    const out = await res.json().catch(() => ({}));
    return res.ok ? out : { error: out?.error ?? `HTTP ${res.status}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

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

    const body = await req.json();
    const action = body.action;
    const text = typeof body.text === "string" ? body.text : "";
    if (action !== "preview" && action !== "confirm") {
      return json({ error: "Acción no válida (preview | confirm)." }, 400);
    }
    if (!text.trim()) return json({ error: "Falta 'text'." }, 400);
    if (text.length > MAX_TEXT) {
      return json(
        { error: `El texto es demasiado largo (máx. ${MAX_TEXT}).` },
        400,
      );
    }
    const year = Number.isInteger(body.year)
      ? body.year as number
      : parseInt(todayInBrussels().slice(0, 4), 10);

    const supabase = createClient(url, serviceKey);
    const write = action === "confirm";
    const overrides = sanitizeOverrides(body.overrides);
    const plan = await buildPlan(supabase, text, year, write, overrides);

    if (!write) {
      return json({
        success: true,
        rows: plan.rows.map(publicRow),
        ignored: plan.ignored,
        warnings: plan.warnings,
        summary: summarize(plan.rows),
      });
    }

    // ── Confirmar ──────────────────────────────────────────────────────────
    const errors: string[] = [];
    let inserted = 0;
    let filled = 0;

    const toInsert = plan.rows.filter((r) => r.action === "insert");
    for (const batch of chunkArray(toInsert, 100)) {
      const { error } = await supabase.from("tours").upsert(
        batch.map((r) => r._insert!),
        { onConflict: "service_id", ignoreDuplicates: true },
      );
      if (error) errors.push(error.message);
      else inserted += batch.length;
    }

    for (const r of plan.rows.filter((x) => x.action === "fill")) {
      const { error } = await supabase.from("tours").update(r._patch!)
        .eq("service_id", r.service_id);
      if (error) errors.push(`${r.service_id}: ${error.message}`);
      else filled++;
    }

    // Filas del Sheet: se piden para todos los tours del mensaje; append_tours
    // es idempotente y solo crea las que todavía no tienen fila.
    const sheet = await appendToSheet(
      plan.rows.filter((r) => r.action !== "conflict").map((r) => r.service_id),
    );

    return json({
      success: errors.length === 0,
      inserted,
      filled,
      unchanged: plan.rows.filter((r) => r.action === "unchanged").length,
      conflicts: plan.rows.filter((r) => r.action === "conflict").map(
        publicRow,
      ),
      warnings: plan.warnings,
      sheet,
      errors,
    });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
