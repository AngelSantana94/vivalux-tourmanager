import { supabase } from "../../../lib/supabaseClient";
import type { RateEntry, RateProduct } from "./types";

// El select trae el nombre del operador con un join; según la relación llega
// como objeto o como lista de uno, así que se acepta cualquiera de las dos.
interface Row {
  operator_id: string;
  product: string;
  invoiced: boolean | null;
  price: number | string;
  guide_pay: number | string;
  city: string | null;
  tour_type: string | null;
  operator: { name: string } | { name: string }[] | null;
}

// Todas las tarifas de todos los operadores. La RLS deja leerlas a cualquier
// usuario con sesión, porque los guías calculan sus importes con ellas.
export async function fetchRateEntries(): Promise<RateEntry[]> {
  const { data, error } = await supabase
    .from("operator_rates")
    .select(
      "operator_id, product, invoiced, price, guide_pay, operator:tour_operators ( name ), city, tour_type",
    );

  if (error) throw new Error(`Error obteniendo tarifas: ${error.message}`);

  return ((data ?? []) as unknown as Row[]).map((r) => {
    const op = Array.isArray(r.operator) ? r.operator[0] : r.operator;
    const invoiced = !!r.invoiced;
    return {
      operatorId: r.operator_id,
      operatorName: op?.name ?? null,
      product: r.product as RateProduct,
      invoiced,
      city: r.city ?? null,
      tourType: r.tour_type ?? null,
      price: Number(r.price),
      guide: Number(r.guide_pay),
      commission: invoiced ? null : Number(r.price) - Number(r.guide_pay),
    };
  });
}
