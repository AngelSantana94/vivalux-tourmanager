import { supabase } from "../../../lib/supabaseClient";
import {
  fetchTourAssignments,
  fetchVisibleGuides,
  PAGE_SIZE,
  pickAssignments,
} from "./assignments.adapter";
import { adaptTours } from "./tourMapper";
import type { CalendarEvent, GuideRef, TourEvent, TourRow } from "./types";

// ─── READ ─────────────────────────────────────────────────────────────────────
// Los alias apuntan a distintas tablas de referencia por columnas de FK
// (sintaxis de Supabase para joins simples a otras tablas en un solo select).
//
// OJO: los guías (lead / back-ups) YA NO se piden aquí con un join. Un join a
// `guides` pasa por el RLS de `guides`, y un guía solo puede leer su propia
// fila: los nombres de sus compañeros llegaban como null. Ahora se resuelven
// aparte con fetchVisibleGuides() (función de Postgres get_visible_guides).
const TOURS_SELECT = `
  *,
  tour_operator:tour_operators!tours_tour_operator_id_fkey ( id, name ),
  provider:providers!tours_provider_id_fkey ( id, name, color, color_bruselas, gradient, gradient_bruselas ),
  tour_leader:tour_leaders!tours_tour_leader_id_fkey ( id, name, phone )
`;

async function fetchTourRows(): Promise<TourRow[]> {
  const rows: TourRow[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tours")
      .select(TOURS_SELECT)
      .order("date", { ascending: true })
      .order("id", { ascending: true }) // desempate estable para la paginación
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(`Error obteniendo tours: ${error.message}`);

    const page = (data as unknown as TourRow[]) ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  return rows;
}

export async function fetchTours(): Promise<CalendarEvent[]> {
  const [rows, guideById, assignmentsByTour] = await Promise.all([
    fetchTourRows(),
    fetchVisibleGuides(),
    fetchTourAssignments(),
  ]);

  const resolve = (id: string | null): GuideRef | null =>
    id ? (guideById.get(id) ?? null) : null;

  const tours: TourEvent[] = rows.map((r) => ({
    ...r,
    guide_lead: resolve(r.guide_lead_id),
    backup_1: resolve(r.backup_1_id),
    backup_2: resolve(r.backup_2_id),
    backup_3: resolve(r.backup_3_id),
    assignments: pickAssignments(r, assignmentsByTour.get(r.id)),
  }));

  // El orden por hora se hace aquí porque a veces start_time es null (sin hora aún)
  return adaptTours(tours).sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
  );
}

// ─── CREATE TOUR ──────────────────────────────────────────────────────────────
export interface NewTourInput {
  tour_type: string;
  date: string;
  start_time?: string;
  city?: string;
  pax?: number;
  meeting_point?: string;
  notes?: string;
}

export async function createTour(input: NewTourInput): Promise<string> {
  const { data, error } = await supabase
    .from("tours")
    .insert({
      tour_type: input.tour_type,
      date: input.date,
      start_time: input.start_time ?? null,
      city: input.city ?? "Brugge",
      pax: input.pax ?? null,
      meeting_point: input.meeting_point ?? null,
      status: "Confirmado",
      notes: input.notes ?? null,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Error creando tour: ${error.message}`);
  return data.id;
}

// ─── UPDATE TOUR ──────────────────────────────────────────────────────────────
export type TourUpdateInput = Partial<{
  tour_type: string;
  date: string;
  start_time: string;
  end_time: string;
  city: string;
  language: string | null;
  pax: number;
  meeting_point: string;
  status: string;
  notes: string;
  period: string;
  provider_id: string | null;
  tour_operator_id: string | null;
  tour_leader_id: string | null;
  tour_leader_phone: string | null;
  board_order: number | null;
  arrival_time: string | null;
  visita_o_tour: string | null;
  almuerzo: string | null;
  cena: string | null;
  transporte: string | null;
  contacto_transporte: string | null;
  service_id: string | null;
}>;

export async function updateTour(
  id: string,
  input: TourUpdateInput,
): Promise<void> {
  const { error } = await supabase.from("tours").update(input).eq("id", id);
  if (error) throw new Error(`Error actualizando tour: ${error.message}`);
}

// ─── DELETE TOUR ──────────────────────────────────────────────────────────────
export async function deleteTour(id: string): Promise<void> {
  const { error } = await supabase.from("tours").delete().eq("id", id);
  if (error) throw new Error(`Error eliminando tour: ${error.message}`);
}

// Borra varios tours a la vez (hoja del mes). Comprueba cuántas filas se
// borraron de verdad: con RLS, un borrado sin permiso no da error, solo 0 filas.
export async function deleteTours(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { data, error } = await supabase
    .from("tours")
    .delete()
    .in("id", ids)
    .select("id");
  if (error) throw new Error(`Error eliminando tours: ${error.message}`);
  if ((data?.length ?? 0) < ids.length) {
    throw new Error(
      `Solo se borraron ${data?.length ?? 0} de ${ids.length} tours (¿permisos?)`,
    );
  }
}
