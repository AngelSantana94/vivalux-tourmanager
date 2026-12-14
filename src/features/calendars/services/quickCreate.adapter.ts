// Acceso a Supabase del alta manual de tours.
import { supabase } from "../../../lib/supabaseClient";
import type { Database } from "../../../types/database.types";
import type { SheetChoice, TourLink } from "./quickCreate.types";

export type ManualTourInsert = Database["public"]["Tables"]["tours"]["Insert"];

// Supabase devuelve máx. 1000 filas por consulta, así que se pagina.
async function fetchTourLinks(): Promise<TourLink[]> {
  const rows: TourLink[] = [];

  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("tours")
      .select("provider_id, tour_operator_id, tour_leader_id, tour_type")
      .order("id")
      .range(from, from + 999);

    if (error) throw error;

    const page = (data ?? []) as TourLink[];
    rows.push(...page);
    if (page.length < 1000) break;
  }

  return rows;
}

export async function fetchFormLists() {
  const [providers, operators, leaders, links] = await Promise.all([
    supabase.from("providers").select("id, name").order("name"),
    supabase.from("tour_operators").select("id, name").order("name"),
    supabase.from("tour_leaders").select("id, name, phone").order("name"),
    fetchTourLinks(),
  ]);

  if (providers.error) throw providers.error;
  if (operators.error) throw operators.error;
  if (leaders.error) throw leaders.error;

  return {
    providers: providers.data ?? [],
    operators: operators.data ?? [],
    leaders: leaders.data ?? [],
    links,
  };
}

// De los IDs pedidos, cuáles existen ya.
export async function fetchTakenServiceIds(ids: string[]) {
  const { data, error } = await supabase
    .from("tours")
    .select("service_id")
    .in("service_id", ids);

  if (error) {
    throw new Error(`No se pudo comprobar el Club de los 60: ${error.message}`);
  }

  return new Set((data ?? []).map((r) => r.service_id));
}

export async function insertManualTours(rows: ManualTourInsert[]) {
  const { error } = await supabase.from("tours").insert(rows);

  if (!error) return;

  // 23505 = ID de servicio repetido (el ID es único entre todas las agendas)
  if (error.code === "23505") {
    throw new Error(
      "Ya existe un tour con ese ID de servicio. Cámbialo o déjalo vacío para que se genere uno.",
    );
  }
  throw new Error(`Error creando el tour: ${error.message}`);
}

// Pide a la edge function del proveedor que cree la fila en su Sheet.
// Devuelve null si todo fue bien o el motivo del fallo.
export async function appendTourToSheet(
  fn: string,
  serviceIds: string[],
  sheet: SheetChoice | null,
): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke(fn, {
    // `sheetSource` solo se envía para Bespoke (Brujas / Bruselas).
    body: {
      action: "append_tours",
      serviceIds,
      ...(sheet ? { sheetSource: sheet } : {}),
    },
  });

  if (error) {
    let message = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) message = body.error;
    } catch {
      // sin detalle adicional
    }
    return message;
  }

  if (data?.failed?.length) {
    return data.failed[0]?.reason ?? "error desconocido";
  }
  if (data?.error) return String(data.error);

  return null;
}
