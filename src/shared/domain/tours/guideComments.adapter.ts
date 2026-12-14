import { supabase } from "../../../lib/supabaseClient";

// ─── COMENTARIO INTERNO DEL GUÍA (tour_guide_comments) ───────────────────────
// Privado: lo ve su autor y la admin. La BD ya filtra (RLS): un guía solo
// recibe el suyo; la admin recibe el de todos.
export interface TourGuideComment {
  guideId: string;
  guideName: string;
  comment: string;
  updatedAt: string;
}

export async function fetchTourComments(
  tourId: string,
): Promise<TourGuideComment[]> {
  const { data, error } = await supabase
    .from("tour_guide_comments")
    .select("guide_id, comment, updated_at, guides(name)")
    .eq("tour_id", tourId)
    .order("created_at", { ascending: true });
  if (error) {
    throw new Error(`No se pudieron cargar los comentarios: ${error.message}`);
  }

  return (data ?? []).map((r) => ({
    guideId: r.guide_id,
    guideName: r.guides?.name ?? "—",
    comment: r.comment,
    updatedAt: r.updated_at,
  }));
}

// Siempre se guarda a nombre del guía que llama (lo decide el servidor).
// Texto vacío = borrar el comentario.
export async function saveTourComment(
  tourId: string,
  comment: string,
): Promise<void> {
  const { error } = await supabase.rpc("set_tour_guide_comment", {
    p_tour_id: tourId,
    p_comment: comment,
  });
  if (error) throw new Error(error.message);
}
