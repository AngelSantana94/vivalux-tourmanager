import { supabase } from "../../../lib/supabaseClient";

// ─── RADIOS DEL TOUR (tour_radios) ────────────────────────────────────────────
// Un tour puede tener varias filas: una por guía que aporta radios.
export interface TourRadio {
  guideId: string;
  guideName: string;
  quantity: number;
}

export async function fetchTourRadios(tourId: string): Promise<TourRadio[]> {
  const { data, error } = await supabase
    .from("tour_radios")
    .select("guide_id, quantity, guides(name)")
    .eq("tour_id", tourId)
    .order("created_at", { ascending: true });
  if (error) {
    throw new Error(`No se pudieron cargar las radios: ${error.message}`);
  }

  return (data ?? []).map((r) => ({
    guideId: r.guide_id,
    guideName: r.guides?.name ?? "—",
    quantity: r.quantity,
  }));
}

export async function saveTourRadios(
  tourId: string,
  items: { guideId: string; quantity: number }[],
): Promise<void> {
  const { error } = await supabase.rpc("admin_set_tour_radios", {
    p_tour_id: tourId,
    p_items: items.map((i) => ({ guide_id: i.guideId, quantity: i.quantity })),
  });
  if (error) throw new Error(error.message);
}
