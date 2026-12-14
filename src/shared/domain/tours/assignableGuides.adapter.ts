import { supabase } from "../../../lib/supabaseClient";
import type { AvailabilityShift } from "../availability";
import { normalizePeriod, periodsOverlap } from "./period";
import type { TourPeriod } from "./types";

// ─── GUÍAS ASIGNABLES A UN TOUR ───────────────────────────────────────────────
// Un guía aparece en la lista SOLO si:
//   1) dio disponibilidad ese día por la webapp (sin datos = no aparece;
//      no hay "mostrar todos": la confirmación es únicamente por este canal), y
//   2) no choca con otro tour no cancelado del mismo día (ver regla abajo).
//
// REGLA DE CHOQUE (misma fecha, tours no cancelados):
//   AM + PM  → permitido
//   AM + AM  → NO
//   PM + PM  → NO
//   NT + NT  → NO
//   NT + AM/PM → no choca (por eso cada tour debería pasar a AM o PM cuanto antes)
//   FULLDAY + AM / PM / FULLDAY → NO (el día completo ocupa AM y PM)
//   FULLDAY + NT → no choca
//
// DISPONIBILIDAD para un tour FULLDAY: el guía tiene que cubrir el día entero
// (FULL, o AM y PM a la vez). Un bloqueo en AM, PM o FULL lo descarta.

// Si true, ser back-up en otro tour de la misma franja también bloquea al guía.
// Si Rocío quiere que solo cuente el lead, ponlo en false.
const BACKUPS_COUNT_AS_BUSY = true;

export async function fetchAvailableGuideIdsForDate(
  date: string,
  tourPeriod: TourPeriod,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("guide_availability")
    .select("guide_id, status, shift")
    .eq("date", date);

  if (error) {
    throw new Error(
      `Error obteniendo disponibilidad de guías: ${error.message}`,
    );
  }

  const availableShifts = new Map<string, Set<string>>();
  const blocked = new Set<string>();

  // ¿Esta fila de disponibilidad aplica a la franja del tour?
  //  · FULL aplica a cualquier franja.
  //  · NT (tour sin franja definida) acepta cualquier fila: la disponibilidad
  //    se guarda como día completo, así que basta con que el guía la haya dado.
  //  · AM solo aplica a tours AM; PM solo a tours PM.
  //  · FULLDAY: aplican las filas AM, PM y FULL (ver cobertura abajo).
  const applies = (shift: AvailabilityShift): boolean =>
    shift === "FULL" ||
    tourPeriod === "NT" ||
    shift === tourPeriod ||
    (tourPeriod === "FULLDAY" && (shift === "AM" || shift === "PM"));

  for (const row of data ?? []) {
    const shift = row.shift as AvailabilityShift;
    if (!applies(shift)) continue;

    if (row.status === "blocked") blocked.add(row.guide_id);
    else if (row.status === "available") {
      const s = availableShifts.get(row.guide_id) ?? new Set<string>();
      s.add(shift);
      availableShifts.set(row.guide_id, s);
    }
  }

  // Un tour FULLDAY exige cubrir el día entero: FULL, o AM y PM a la vez.
  const available = new Set<string>();
  for (const [id, shifts] of availableShifts) {
    if (
      tourPeriod !== "FULLDAY" ||
      shifts.has("FULL") ||
      (shifts.has("AM") && shifts.has("PM"))
    ) {
      available.add(id);
    }
  }

  // Un bloqueo explícito que aplique a la franja gana sobre cualquier "available".
  for (const id of blocked) available.delete(id);

  return available;
}

// Guías ocupados ese día en OTROS tours no cancelados que chocan con `tourPeriod`.
export async function fetchBusyGuideIdsForDate(
  date: string,
  tourPeriod: TourPeriod,
  excludeTourId?: string,
): Promise<Set<string>> {
  let query = supabase
    .from("tours")
    .select("id, period, guide_lead_id, backup_1_id, backup_2_id, backup_3_id")
    .eq("date", date)
    // .neq solo excluiría también los null; así se conservan los tours sin status.
    .or("status.is.null,status.neq.Cancelado");

  if (excludeTourId) query = query.neq("id", excludeTourId);

  const { data, error } = await query;

  if (error) {
    throw new Error(`Error obteniendo guías ocupados: ${error.message}`);
  }

  const rows = data ?? [];

  const busy = new Set<string>();

  for (const row of rows) {
    // Choca si es la misma franja (AM-AM, PM-PM, NT-NT) o si uno de los dos
    // es FULLDAY y el otro AM / PM / FULLDAY.
    if (!periodsOverlap(normalizePeriod(row.period), tourPeriod)) continue;

    const ids = [row.guide_lead_id];
    if (BACKUPS_COUNT_AS_BUSY) {
      ids.push(row.backup_1_id, row.backup_2_id, row.backup_3_id);
    }

    for (const id of ids) if (id) busy.add(id);
  }

  return busy;
}

// Conjunto final de guías que se pueden asignar a este tour.
export async function fetchAssignableGuideIds(
  date: string,
  tourPeriod: TourPeriod,
  tourId?: string,
): Promise<Set<string>> {
  const [available, busy] = await Promise.all([
    fetchAvailableGuideIdsForDate(date, tourPeriod),
    fetchBusyGuideIdsForDate(date, tourPeriod, tourId),
  ]);

  for (const id of busy) available.delete(id);
  return available;
}
