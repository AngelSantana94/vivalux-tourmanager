import { supabase } from "../../../lib/supabaseClient";

// Guarda el orden de una celda (fecha + franja): posición 0..n-1.
export async function saveBoardOrder(orderedIds: string[]): Promise<void> {
  const results = await Promise.all(
    orderedIds.map((id, i) =>
      supabase.from("tours").update({ board_order: i }).eq("id", id),
    ),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    throw new Error(`Error guardando el orden: ${failed.error.message}`);
  }
}
