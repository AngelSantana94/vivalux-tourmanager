import { supabase } from "../../lib/supabaseClient";

// commission_payments todavía no está en los tipos generados de Supabase.
// Cuando regeneres los tipos puedes quitar este cast y usar `supabase` directo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

/** Clave de un cobro: "tour|guía". */
export const payKey = (tourId: string, guideId: string) =>
  `${tourId}|${guideId}`;

// Cobros ya marcados de estos tours. Devuelve un Set de payKey.
// Se pide por lotes de 100 tours para no pasarse de longitud en la URL.
export async function fetchCommissionPayments(
  tourIds: string[],
): Promise<Set<string>> {
  const paid = new Set<string>();

  for (let i = 0; i < tourIds.length; i += 100) {
    const { data, error } = await db
      .from("commission_payments")
      .select("tour_id, guide_id")
      .eq("status", "paid") // ← solo los cobrados
      .in("tour_id", tourIds.slice(i, i + 100));

    if (error) {
      throw new Error(`Error obteniendo cobros de comisión: ${error.message}`);
    }

    for (const r of (data ?? []) as { tour_id: string; guide_id: string }[]) {
      paid.add(payKey(r.tour_id, r.guide_id));
    }
  }

  return paid;
}

export async function setCommissionStatus(
  tourId: string,
  guideId: string,
  status: "paid" | "pending",
): Promise<void> {
  const { error } = await supabase.rpc("set_commission_status", {
    p_tour_id: tourId,
    p_guide_id: guideId,
    p_status: status,
  });

  if (error) {
    throw new Error(`Error actualizando el cobro: ${error.message}`);
  }
}

// Atajos
export const markCommissionPaid = (tourId: string, guideId: string) =>
  setCommissionStatus(tourId, guideId, "paid");

export const markCommissionPending = (tourId: string, guideId: string) =>
  setCommissionStatus(tourId, guideId, "pending");
