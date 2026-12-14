import { supabase } from "../../../lib/supabaseClient";

// ─── DUPLICAR TOUR ────────────────────────────────────────────────────────────
// Copia TODA la fila (franja, proveedor, operador, pax, notas, campos de
// Bruselas…) salvo lo que no debe repetirse: id, created_at, los guías
// asignados (para no duplicar asignaciones) y el orden manual del tablero.
// El service_id nuevo es el original + "X1"; si ya existe, "X2", etc.
// Duplicar "ABCX1" también da "ABCX2": se parte siempre del ID base.
// Si el tour no tiene service_id, la copia tampoco.
export async function duplicateTour(
  id: string,
): Promise<{ id: string; serviceId: string | null }> {
  const { data: row, error: e1 } = await supabase
    .from("tours")
    .select("*")
    .eq("id", id)
    .single();
  if (e1 || !row) {
    throw new Error(`No se pudo leer el tour: ${e1?.message ?? "no existe"}`);
  }

  // Todo menos lo que no debe repetirse (ver comentario de arriba).
  const {
    id: _id,
    created_at: _createdAt,
    updated_at: _updatedAt,
    guide_lead_id: _lead,
    backup_1_id: _b1,
    backup_2_id: _b2,
    backup_3_id: _b3,
    board_order: _order,
    ...copy
  } = row;

  const original = row.service_id ?? null;
  let newServiceId: string | null = null;

  if (original) {
    const base = original.replace(/X\d+$/i, "");
    const esc = base.replace(/[\\%_]/g, (c) => "\\" + c);
    const { data: taken, error: e2 } = await supabase
      .from("tours")
      .select("service_id")
      .like("service_id", esc + "X%");
    if (e2) throw new Error(`No se pudo calcular el ID: ${e2.message}`);

    const used = new Set(
      (taken ?? []).map((r) => String(r.service_id ?? "").toLowerCase()),
    );
    let n = 1;
    while (used.has(`${base}x${n}`.toLowerCase())) n++;
    newServiceId = `${base}X${n}`;
  }
  const { data, error } = await supabase
    .from("tours")
    .insert({ ...copy, service_id: newServiceId })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`Error duplicando tour: ${error?.message ?? "sin datos"}`);
  }
  return { id: data.id, serviceId: newServiceId };
}
