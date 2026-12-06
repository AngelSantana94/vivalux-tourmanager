import { supabase } from "../../lib/supabaseClient";
import type { RateEntry, RateProduct } from "../BillingRules";

// operator_rates no está en los tipos generados de Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

interface Row {
  operator_id: string;
  product: RateProduct;
  invoiced: boolean;
  price: number | string;
  guide_pay: number | string;
  city: string | null;
  tour_type: string | null;
  operator: { name: string } | { name: string }[] | null;
}

// Todas las tarifas de todos los operadores. La RLS deja leerlas a cualquier
// usuario con sesión, porque los guías calculan sus importes con ellas.
export async function fetchRateEntries(): Promise<RateEntry[]> {
  const { data, error } = await db
    .from("operator_rates")
    .select(
      "operator_id, product, invoiced, price, guide_pay, operator:tour_operators ( name ), city, tour_type",
    );

  if (error) throw new Error(`Error obteniendo tarifas: ${error.message}`);

  return ((data ?? []) as Row[]).map((r) => {
    const op = Array.isArray(r.operator) ? r.operator[0] : r.operator;
    const invoiced = !!r.invoiced;
    return {
      operatorId: r.operator_id,
      operatorName: op?.name ?? null,
      product: r.product,
      invoiced,
      city: r.city ?? null,
      tourType: r.tour_type ?? null,
      price: Number(r.price),
      guide: Number(r.guide_pay),
      commission: invoiced ? null : Number(r.price) - Number(r.guide_pay),
    };
  });
}
