import { supabase } from "../../../lib/supabaseClient";

export type GuideTourRole = "T" | "B1" | "B2" | "B3"; // titular / back-ups
export type GuideTourPeriod = "AM" | "PM" | "NT";

export interface GuideCalendarTour {
  id: string;
  date: string; // YYYY-MM-DD
  period: GuideTourPeriod;
  status: string | null;
  tourType: string | null;
  pax: number;
  providerId: string | null;
  operatorName: string | null;
  role: GuideTourRole; // puesto que ocupa ESTE guía en el tour
}

// Forma de la fila con el join del operador.
interface TourRow {
  id: string;
  date: string;
  period: string | null;
  status: string | null;
  tour_type: string | null;
  pax: number | null;
  provider_id: string | null;
  guide_lead_id: string | null;
  backup_1_id: string | null;
  backup_2_id: string | null;
  backup_3_id: string | null;
  tour_operator: { id: string; name: string } | null;
}

const PERIOD_ORDER: Record<GuideTourPeriod, number> = { AM: 0, PM: 1, NT: 2 };

function normalizePeriod(p: string | null): GuideTourPeriod {
  return p === "AM" || p === "PM" ? p : "NT";
}

// Tours en los que el guía es titular o back-up, entre dos fechas (inclusive).
// Los cancelados no se devuelven: no ocupan al guía. La RLS decide qué ve cada
// cuenta (la coordinadora todo; un guía solo lo suyo).
export async function fetchGuideTours(
  guideId: string,
  from: string,
  to: string,
): Promise<GuideCalendarTour[]> {
  const { data, error } = await supabase
    .from("tours")
    .select(
      `id, date, period, status, tour_type, pax, provider_id,
       guide_lead_id, backup_1_id, backup_2_id, backup_3_id,
       tour_operator:tour_operators!tours_tour_operator_id_fkey ( id, name )`,
    )
    .or(
      `guide_lead_id.eq.${guideId},backup_1_id.eq.${guideId},backup_2_id.eq.${guideId},backup_3_id.eq.${guideId}`,
    )
    .gte("date", from)
    .lte("date", to)
    .order("date", { ascending: true })
    .order("id", { ascending: true });

  if (error) throw new Error(`Error obteniendo tours del guía: ${error.message}`);

  const rows = (data ?? []) as unknown as TourRow[];

  return rows
    .filter((r) => r.status !== "Cancelado")
    .map((r) => {
      const role: GuideTourRole =
        r.guide_lead_id === guideId
          ? "T"
          : r.backup_1_id === guideId
            ? "B1"
            : r.backup_2_id === guideId
              ? "B2"
              : "B3";
      return {
        id: r.id,
        date: String(r.date).slice(0, 10),
        period: normalizePeriod(r.period),
        status: r.status,
        tourType: r.tour_type,
        pax: r.pax ?? 0,
        providerId: r.provider_id,
        operatorName: r.tour_operator?.name ?? null,
        role,
      };
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        PERIOD_ORDER[a.period] - PERIOD_ORDER[b.period],
    );
}
