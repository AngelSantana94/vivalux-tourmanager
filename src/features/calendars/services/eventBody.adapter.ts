import { supabase } from "../../../lib/supabaseClient";
import {
  overlappingPeriods,
  type TourPeriod,
} from "../../../shared/domain/tours";

// ─── DATOS DE REFERENCIA PARA EDITAR UN TOUR ────────────────────────────────
// SOLO para la coordinadora: contienen correos y teléfonos de guías y de
// guías correo, y solo se usan para editar.
// Igual que antes, un fallo en una consulta no impide usar las demás: se
// registra y esa lista queda vacía.
export async function fetchEditorReferenceData() {
  const [guides, providers, operators, leaders, history] = await Promise.all([
    supabase
      .from("guides")
      .select("id, name, phone, email, radio_quantity, city, languages")
      .order("name"),
    supabase.from("providers").select("id, name").order("name"),
    supabase.from("tour_operators").select("id, name").order("name"),
    supabase.from("tour_leaders").select("id, name, phone").order("name"),
    supabase
      .from("tours")
      .select("tour_leader_id, tour_operator_id")
      .not("tour_leader_id", "is", null)
      .not("tour_operator_id", "is", null),
  ]);

  for (const r of [guides, providers, operators, leaders, history]) {
    if (r.error) console.error("Error cargando datos de referencia:", r.error);
  }

  // Con qué operadores ha trabajado cada guía correo (leader -> {operadores}).
  const leaderOperators = new Map<string, Set<string>>();
  for (const row of history.data ?? []) {
    if (!row.tour_leader_id || !row.tour_operator_id) continue;
    const set = leaderOperators.get(row.tour_leader_id) ?? new Set<string>();
    set.add(row.tour_operator_id);
    leaderOperators.set(row.tour_leader_id, set);
  }

  return {
    guides: guides.data ?? [],
    providers: providers.data ?? [],
    operators: operators.data ?? [],
    tourLeaders: leaders.data ?? [],
    leaderOperators,
  };
}

export type EditorReferenceData = Awaited<
  ReturnType<typeof fetchEditorReferenceData>
>;
export type EditorGuide = EditorReferenceData["guides"][number];

// Guías ya ocupados en OTROS tours que chocan con esta fecha y franja
// (un FULLDAY choca con AM, PM y FULLDAY; AM/PM chocan también con FULLDAY).
// Se separan por el puesto que ocupan allí. Los tours cancelados no cuentan.
export async function fetchGuidesBusyElsewhere(
  date: string,
  period: TourPeriod,
  excludeTourId: string,
): Promise<{ leads: Set<string>; backups: Set<string> }> {
  const { data, error } = await supabase
    .from("tours")
    .select(
      "id, period, status, guide_lead_id, backup_1_id, backup_2_id, backup_3_id",
    )
    .eq("date", date)
    .in("period", overlappingPeriods(period))
    .neq("id", excludeTourId);
  if (error) throw new Error(error.message);

  const leads = new Set<string>();
  const backups = new Set<string>();

  for (const tour of data ?? []) {
    if (tour.status === "Cancelado") continue;

    if (tour.guide_lead_id) leads.add(tour.guide_lead_id);
    if (tour.backup_1_id) backups.add(tour.backup_1_id);
    if (tour.backup_2_id) backups.add(tour.backup_2_id);
    if (tour.backup_3_id) backups.add(tour.backup_3_id);
  }

  return { leads, backups };
}
