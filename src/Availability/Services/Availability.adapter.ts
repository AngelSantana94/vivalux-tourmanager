import { supabase } from "../../lib/supabaseClient";
import type { SupabaseClient } from "@supabase/supabase-js";
export type AvailabilityStatus = "available" | "blocked";
export type AvailabilityShift = "AM" | "PM" | "FULL";

// guide_day_notes aún no está en database.types.ts: cliente sin tipos.
// Cuando regeneres los tipos puedes quitar este cast.
const notesDb = supabase as unknown as SupabaseClient;

export interface GuideAvailability {
  status: AvailabilityStatus;
  shift: AvailabilityShift;
}

export async function fetchGuideIdForCurrentUser(): Promise<string | null> {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) return null;

  const { data, error } = await supabase
    .from("guides")
    .select("id")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (error || !data) return null;
  return data.id;
}

export async function fetchAvailabilityForRange(
  guideId: string,
  fromDate: string,
  toDate: string,
): Promise<Record<string, GuideAvailability>> {
  const { data, error } = await supabase
    .from("guide_availability")
    .select("date, status, shift")
    .eq("guide_id", guideId)
    .gte("date", fromDate)
    .lte("date", toDate);

  if (error) {
    throw new Error(`Error obteniendo disponibilidad: ${error.message}`);
  }

  const map: Record<string, GuideAvailability> = {};

  for (const row of data ?? []) {
    map[row.date] = {
      status: row.status as AvailabilityStatus,
      shift: row.shift as AvailabilityShift,
    };
  }

  return map;
}

// Notas del guía en un rango de fechas: { "2026-10-20": "texto" }.
// Van aparte de la disponibilidad: no dependen del estado del día.
export async function fetchNotesForRange(
  guideId: string,
  fromDate: string,
  toDate: string,
): Promise<Record<string, string>> {
  const { data, error } = await notesDb
    .from("guide_day_notes")
    .select("date, note")
    .eq("guide_id", guideId)
    .gte("date", fromDate)
    .lte("date", toDate);

  if (error) {
    throw new Error(`Error obteniendo notas: ${error.message}`);
  }

  const map: Record<string, string> = {};
  for (const row of data ?? []) {
    map[row.date as string] = row.note as string;
  }
  return map;
}

// Guarda los cambios de notas de una vez.
// Texto vacío = borrar la nota de ese día.
export async function saveDayNotes(
  guideId: string,
  notes: Record<string, string>,
): Promise<void> {
  const toUpsert: {
    guide_id: string;
    date: string;
    note: string;
    updated_at: string;
  }[] = [];
  const toDelete: string[] = [];

  for (const [date, text] of Object.entries(notes)) {
    const clean = text.trim();
    if (clean) {
      toUpsert.push({
        guide_id: guideId,
        date,
        note: clean,
        updated_at: new Date().toISOString(),
      });
    } else {
      toDelete.push(date);
    }
  }

  if (toUpsert.length > 0) {
    const { error } = await notesDb
      .from("guide_day_notes")
      .upsert(toUpsert, { onConflict: "guide_id,date" });

    if (error) {
      throw new Error(`Error guardando notas: ${error.message}`);
    }
  }

  if (toDelete.length > 0) {
    const { error } = await notesDb
      .from("guide_day_notes")
      .delete()
      .eq("guide_id", guideId)
      .in("date", toDelete);

    if (error) {
      throw new Error(`Error borrando notas: ${error.message}`);
    }
  }
}

/**
 * Guarda la disponibilidad de los días seleccionados.
 *
 * IMPORTANTE:
 * Si ya existía algo para ese día, se elimina independientemente
 * del turno anterior y se inserta el nuevo estado/turno.
 *
 * Ejemplo:
 * FULL → AM      = AM
 * AM   → PM      = PM
 * PM   → FULL    = FULL
 * AM   → blocked = blocked/FULL
 */
export async function setAvailabilityDays(
  guideId: string,
  dates: string[],
  status: AvailabilityStatus,
  shift: AvailabilityShift,
): Promise<void> {
  if (dates.length === 0) return;

  // Eliminamos cualquier registro previo de esos días,
  // independientemente de si era AM, PM o FULL.
  const { error: delErr } = await supabase
    .from("guide_availability")
    .delete()
    .eq("guide_id", guideId)
    .in("date", dates);

  if (delErr) {
    throw new Error(
      `Error limpiando disponibilidad: ${delErr.message}`,
    );
  }

  const rows = dates.map((date) => ({
    guide_id: guideId,
    date,
    shift,
    status,
  }));

  const { error: insErr } = await supabase
    .from("guide_availability")
    .insert(rows);

  if (insErr) {
    throw new Error(
      `Error guardando disponibilidad: ${insErr.message}`,
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// AÑADIR AL FINAL de Services/Availability.adapter.ts
// (no cambia nada de lo que ya tienes; `supabase` y los tipos ya están
// importados/definidos arriba en ese archivo)
// ═══════════════════════════════════════════════════════════════════════════

// Disponibilidad de TODOS los guías en un día concreto (la usa el panel del
// calendario). Hay como mucho una fila por guía y día, porque
// setAvailabilityDays borra lo anterior antes de insertar.
export interface DayGuideAvailability {
  guide: { id: string; name: string };
  status: AvailabilityStatus;
  shift: AvailabilityShift;
}

export async function fetchGuidesAvailabilityForDate(
  date: string,
): Promise<DayGuideAvailability[]> {
  const { data, error } = await supabase
    .from("guide_availability")
    .select("guide_id, status, shift")
    .eq("date", date);

  if (error) {
    throw new Error(
      `Error obteniendo disponibilidad del día: ${error.message}`,
    );
  }

  const rows = data ?? [];
  if (rows.length === 0) return [];

  // Dos consultas en vez de un join: así no dependemos del nombre de la FK.
  const ids = [...new Set(rows.map((r) => r.guide_id as string))];
  const { data: guides, error: guidesError } = await supabase
    .from("guides")
    .select("id, name")
    .in("id", ids);

  if (guidesError) {
    throw new Error(`Error obteniendo guías: ${guidesError.message}`);
  }

  const nameById = new Map<string, string>();
  for (const g of guides ?? []) nameById.set(g.id as string, g.name as string);

  const result: DayGuideAvailability[] = [];
  for (const r of rows) {
    const name = nameById.get(r.guide_id as string);
    if (!name) continue;
    result.push({
      guide: { id: r.guide_id as string, name },
      status: r.status as AvailabilityStatus,
      shift: r.shift as AvailabilityShift,
    });
  }

  return result.sort((a, b) => a.guide.name.localeCompare(b.guide.name));
}
