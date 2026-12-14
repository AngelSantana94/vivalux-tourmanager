import { supabase } from "../../../lib/supabaseClient";
import type { TablesUpdate } from "../../../types/database.types";
import type {
  AssignmentRow,
  GuideRef,
  GuideSlot,
  SlotAssignment,
  TourRow,
} from "./types";

// Supabase devuelve máximo 1000 filas por petición: se pagina para no perder filas.
export const PAGE_SIZE = 1000;

/**
 * Guías que el usuario actual puede ver: la coordinadora, todos; un guía, él
 * mismo y sus compañeros de tour. Indexados por id para resolver los puestos.
 */
export async function fetchVisibleGuides(): Promise<Map<string, GuideRef>> {
  const { data, error } = await supabase.rpc("get_visible_guides");
  if (error) throw new Error(`Error obteniendo guías: ${error.message}`);

  const byId = new Map<string, GuideRef>();
  for (const g of data ?? []) byId.set(g.id, g);
  return byId;
}

// Asignaciones activas y rechazadas de tours de hoy en adelante, agrupadas por
// tour. La RLS de `tour_assignments` ya decide qué ve cada cuenta.
export async function fetchTourAssignments(): Promise<
  Map<string, AssignmentRow[]>
> {
  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD en hora local
  const byTour = new Map<string, AssignmentRow[]>();

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tour_assignments")
      .select("id, tour_id, guide_id, slot, status, tours!inner(date)")
      .in("status", ["pending", "accepted", "rejected"])
      .gte("tours.date", today)
      .order("assigned_at", { ascending: false })
      .order("id", { ascending: true }) // desempate estable para la paginación
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Error obteniendo asignaciones: ${error.message}`);
    }

    const page = (data ?? []) as AssignmentRow[];
    for (const a of page) {
      const list = byTour.get(a.tour_id) ?? [];
      list.push(a);
      byTour.set(a.tour_id, list);
    }
    if (page.length < PAGE_SIZE) break;
  }

  return byTour;
}

// Por puesto: la asignación activa del guía que está ahora en tours.<slot>;
// si el puesto está vacío, el rechazo más reciente (para que la coordinadora
// vea que alguien dijo que no, y no que el guía desapareció sin más).
export function pickAssignments(
  tour: TourRow,
  list: AssignmentRow[] | undefined,
): Partial<Record<GuideSlot, SlotAssignment>> {
  const out: Partial<Record<GuideSlot, SlotAssignment>> = {};

  for (const a of list ?? []) {
    const currentGuideId = tour[a.slot];
    const value: SlotAssignment = {
      id: a.id,
      guideId: a.guide_id,
      status: a.status,
    };

    if (a.status === "pending" || a.status === "accepted") {
      if (a.guide_id === currentGuideId) out[a.slot] = value;
    } else if (a.status === "rejected" && !currentGuideId && !out[a.slot]) {
      out[a.slot] = value;
    }
  }

  return out;
}

// ─── CONFIRMACIÓN DE ASIGNACIONES (guía acepta / rechaza) ────────────────────
export async function fetchCurrentGuideId(): Promise<string | null> {
  const { data, error } = await supabase.rpc("current_guide_id");
  if (error) throw new Error(`Error obteniendo guía actual: ${error.message}`);
  return data ?? null;
}

export async function respondToAssignment(
  assignmentId: string,
  accept: boolean,
): Promise<void> {
  const { error } = await supabase.rpc("respond_tour_assignment", {
    p_assignment_id: assignmentId,
    p_accept: accept,
  });
  if (error) throw new Error(error.message);
}

export async function adminConfirmAssignment(
  assignmentId: string,
): Promise<void> {
  const { error } = await supabase.rpc("admin_confirm_assignment", {
    p_assignment_id: assignmentId,
  });
  if (error) throw new Error(error.message);
}

// ─── ASIGNAR / DESASIGNAR GUÍA (lead o back-up) ───────────────────────────────
// `slot` en vez de una tabla intermedia: cada tour tiene como máximo un lead
// y tres back-ups, guardados directo en columnas de `tours`.
// El trigger sync_tour_assignments crea / cancela la fila de `tour_assignments`
// dentro de la misma transacción.
export async function assignGuideToTour(
  tourId: string,
  guideId: string,
  slot: GuideSlot = "guide_lead_id",
): Promise<void> {
  const patch: Pick<TablesUpdate<"tours">, GuideSlot> = {};
  patch[slot] = guideId;
  const { error } = await supabase.from("tours").update(patch).eq("id", tourId);
  if (error) throw new Error(`Error asignando guía: ${error.message}`);
}

export async function removeGuideFromTour(
  tourId: string,
  slot: GuideSlot,
): Promise<void> {
  const patch: Pick<TablesUpdate<"tours">, GuideSlot> = {};
  patch[slot] = null;
  const { error } = await supabase.from("tours").update(patch).eq("id", tourId);
  if (error) throw new Error(`Error desasignando guía: ${error.message}`);
}
