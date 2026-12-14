import { supabase } from "../../../lib/supabaseClient";
import type { Database } from "../../../types/database.types";
import type { GeminiTurn, GuideInfo } from "../types";

// Todas las llamadas a Supabase de Mila que no son del historial (ese está en
// assistant.adapter.ts): disponibilidad, guías, radios, datos para editar un
// tour y la función que habla con Gemini.

const PAGE = 1000;

// ─── DISPONIBILIDAD ───────────────────────────────────────────────────────────
export interface AvailabilityRow {
  guide_id: string;
  date: string;
  shift: string;
  status: string;
}

export async function fetchAllAvailability(
  startISO: string,
  endISO: string,
): Promise<AvailabilityRow[]> {
  const rows: AvailabilityRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("guide_availability")
      .select("guide_id, date, shift, status")
      .gte("date", startISO)
      .lte("date", endISO)
      .order("date", { ascending: true })
      .order("guide_id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

// ─── GUÍAS ────────────────────────────────────────────────────────────────────
// Idiomas: se normalizan mayúsculas ("portugués" y "Portugués" son lo mismo).
function normLangs(raw: string[] | null | undefined): string[] {
  const out = new Set<string>();
  for (const l of raw ?? []) {
    const s = String(l).trim();
    if (s) out.add(s.charAt(0).toUpperCase() + s.slice(1).toLowerCase());
  }
  return [...out];
}

export async function fetchGuides(): Promise<GuideInfo[]> {
  const { data, error } = await supabase
    .from("guides")
    .select("id, name, email, phone, city, user_id, languages")
    .order("name");
  if (error) throw error;
  const rows = data ?? [];

  const userIds = rows.map((g) => g.user_id).filter((x): x is string => !!x);
  const avatars = new Map<string, string | null>();
  if (userIds.length) {
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, avatar_url")
      .in("id", userIds);
    (profs ?? []).forEach((p) => avatars.set(p.id, p.avatar_url));
  }

  return rows.map((g) => ({
    id: g.id,
    name: g.name,
    email: g.email,
    phone: g.phone,
    city: g.city,
    avatarUrl: g.user_id ? (avatars.get(g.user_id) ?? null) : null,
    hasAccount: !!g.user_id,
    languages: normLangs(g.languages),
  }));
}

// ─── RADIOS ───────────────────────────────────────────────────────────────────
export interface RangeTour {
  date: string;
  tour_type: string | null;
  service_id: string | null;
}
export interface RadioRow {
  guide_id: string;
  tour_id: string;
  quantity: number;
  payment: string;
}

// Tours del periodo (la fecha del alquiler es la del tour). Sin cancelados.
export async function fetchToursInRange(
  from: string,
  to: string,
): Promise<Map<string, RangeTour>> {
  const tours = new Map<string, RangeTour>();
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from("tours")
      .select("id, date, tour_type, service_id, status")
      .gte("date", from)
      .lte("date", to)
      .order("date", { ascending: true })
      .order("id", { ascending: true })
      .range(start, start + PAGE - 1);
    if (error) throw new Error(`Error obteniendo tours: ${error.message}`);
    const page = data ?? [];
    for (const t of page) {
      if (t.status === "Cancelado") continue;
      tours.set(t.id, {
        date: String(t.date).slice(0, 10),
        tour_type: t.tour_type,
        service_id: t.service_id,
      });
    }
    if (page.length < PAGE) break;
  }
  return tours;
}

// Radios de esos tours (por lotes de 100, como el resto de la app).
export async function fetchRadiosForTours(
  tourIds: string[],
  guideId?: string,
): Promise<RadioRow[]> {
  const radios: RadioRow[] = [];
  for (let i = 0; i < tourIds.length; i += 100) {
    let q = supabase
      .from("tour_radios")
      .select("guide_id, tour_id, quantity, payment")
      .in("tour_id", tourIds.slice(i, i + 100));
    if (guideId) q = q.eq("guide_id", guideId);
    const { data, error } = await q;
    if (error) throw new Error(`Error obteniendo radios: ${error.message}`);
    radios.push(...(data ?? []));
  }
  return radios;
}

// ─── EDITAR UN TOUR ───────────────────────────────────────────────────────────
export interface NamedRef {
  id: string;
  name: string;
}
export interface RefData {
  providers: NamedRef[];
  operators: NamedRef[];
  leaders: (NamedRef & { phone: string | null })[];
}

// Listas para los desplegables del editor. Se cargan una vez (caché de módulo).
let refDataPromise: Promise<RefData> | null = null;
export function loadRefData(): Promise<RefData> {
  if (!refDataPromise) {
    refDataPromise = Promise.all([
      supabase.from("providers").select("id, name").order("name"),
      supabase.from("tour_operators").select("id, name").order("name"),
      supabase.from("tour_leaders").select("id, name, phone").order("name"),
    ])
      .then(([p, o, l]) => ({
        providers: (p.data ?? []) as NamedRef[],
        operators: (o.data ?? []) as NamedRef[],
        leaders: (l.data ?? []) as (NamedRef & { phone: string | null })[],
      }))
      .catch((err) => {
        refDataPromise = null;
        throw err;
      });
  }
  return refDataPromise;
}

type TourRow = Database["public"]["Tables"]["tours"]["Row"];
export type TourEditRow = Pick<
  TourRow,
  | "provider_id"
  | "tour_operator_id"
  | "tour_type"
  | "meeting_point"
  | "tour_leader_id"
  | "tour_leader_phone"
  | "notes"
  | "pax"
>;
export type TourEditPatch = Database["public"]["Tables"]["tours"]["Update"];

export async function fetchTourEditRow(tourId: string): Promise<TourEditRow> {
  const { data, error } = await supabase
    .from("tours")
    .select(
      "provider_id, tour_operator_id, tour_type, meeting_point, tour_leader_id, tour_leader_phone, notes, pax",
    )
    .eq("id", tourId)
    .single();
  if (error || !data) throw error ?? new Error("Tour no encontrado");
  return data;
}

export async function updateTourFields(
  tourId: string,
  patch: TourEditPatch,
): Promise<void> {
  const { error } = await supabase.from("tours").update(patch).eq("id", tourId);
  if (error) throw new Error(error.message);
}

// ─── GEMINI ───────────────────────────────────────────────────────────────────
// La clave de Gemini vive en la edge function `gemini-proxy`, no en el cliente.
export async function callGemini(
  history: GeminiTurn[],
  systemInstruction: string,
): Promise<string> {
  const { data, error } = await supabase.functions.invoke("gemini-proxy", {
    body: {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: history,
      generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
    },
  });

  if (error) {
    let detail = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) detail = JSON.stringify(await ctx.json());
    } catch {
      /* se queda el mensaje genérico */
    }
    console.error("gemini-proxy:", detail);
    throw new Error(`Gemini Proxy Error: ${detail}`);
  }
  if (data?.error) {
    throw new Error(
      `Gemini Error: ${data.error.message || JSON.stringify(data.error)}`,
    );
  }
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "Sin respuesta";
}
