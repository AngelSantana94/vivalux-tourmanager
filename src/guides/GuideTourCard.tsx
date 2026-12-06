import { supabase } from "../lib/supabaseClient";
import spainFlag from "../assets/lenguage-logos/spainFlag.png";
import { TourStatusBadge } from "../Calendars/TourStatusBadge";
// ⚠️ Ajusta esta ruta a donde tengas providerColor (ver providerColor.ts).
import { providerColor } from "./ProviderColor";

// ─── TIPOS ────────────────────────────────────────────────────────────────────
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

// ─── CONSULTA ─────────────────────────────────────────────────────────────────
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

// ─── TARJETA ──────────────────────────────────────────────────────────────────
// · compact (por defecto): la de las celdas del calendario en escritorio. Solo
//   enseña la franja (AM/PM/NT); desde `sm` aparece el detalle. El puesto del
//   guía se distingue por el borde discontinuo de los back-ups y por el
//   tooltip, ya no por texto dentro de la tarjeta.
// · full: la del modal de un día en móvil, con todo el espacio: operador, tipo
//   de tour, estado, franja, puesto y pax.
export default function GuideTourCard({
  tour,
  isPast,
  onSelect,
  variant = "compact",
}: {
  tour: GuideCalendarTour;
  isPast: boolean;
  onSelect?: () => void;
  variant?: "compact" | "full";
}) {
  const color = providerColor(tour.providerId);
  const isBackup = tour.role !== "T";
  const roleLabel = tour.role === "T" ? "Titular" : `Back-up ${tour.role[1]}`;
  const title = [
    tour.tourType,
    tour.operatorName ?? "Sin operador",
    `${tour.period} · ${roleLabel}`,
    tour.pax > 0 ? `pax ${tour.pax}` : null,
  ]
    .filter(Boolean)
    .join(" — ");

  const Tag = onSelect ? "button" : "div";
  const tagProps = onSelect
    ? { type: "button" as const, onClick: onSelect }
    : {};

  // ── Versión grande (modal del día en móvil) ──
  if (variant === "full") {
    return (
      <Tag
        {...tagProps}
        title={title}
        className={[
          "rounded-2xl px-3.5 py-3 w-full min-w-0 overflow-hidden flex flex-col gap-2 text-left text-white shadow-sm",
          isBackup ? "border-2 border-dashed border-white/70" : "",
          onSelect ? "active:scale-[0.98] transition-transform" : "",
          isPast ? "opacity-70" : "",
        ].join(" ")}
        style={{ backgroundColor: color }}
      >
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {/* PROVISIONAL: bandera fija de España, igual que en BoardWeek. */}
            <img
              src={spainFlag}
              alt="ES"
              className="w-5 h-5 rounded-full shrink-0 object-cover"
            />
            <span className="text-sm font-bold leading-tight truncate">
              {tour.operatorName ?? "Sin operador"}
            </span>
          </div>
          {tour.pax > 0 && (
            <span className="text-xs font-semibold shrink-0 opacity-90">
              {tour.pax} pax
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          <span className="text-xs font-medium truncate opacity-90 min-w-0 flex-1">
            {tour.tourType ?? "—"}
          </span>
          {tour.status && (
            <TourStatusBadge
              status={tour.status}
              iconOnly
              size="sm"
              className="ring-1 ring-white/80"
            />
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-black bg-white/25 rounded-md px-2 py-0.5 leading-tight">
            {tour.period}
          </span>
          <span className="text-[11px] font-bold bg-white/25 rounded-md px-2 py-0.5 leading-tight">
            {roleLabel}
          </span>
        </div>
      </Tag>
    );
  }

  // ── Versión compacta (celdas del calendario) ──
  return (
    <Tag
      {...tagProps}
      title={title}
      className={[
        "rounded-lg px-1.5 py-1 w-full min-w-0 overflow-hidden flex flex-col gap-0.5 text-left text-white shadow-xs",
        isBackup ? "border border-dashed border-white/80" : "",
        onSelect ? "active:scale-[0.98] hover:brightness-110 transition-all" : "",
        isPast ? "opacity-60" : "",
      ].join(" ")}
      style={{ backgroundColor: color }}
    >
      {/* Línea 1: bandera + operador (desde sm) · franja */}
      <div className="flex items-center justify-between gap-1 w-full min-w-0">
        <div className="hidden sm:flex items-center gap-1 min-w-0">
          {/* PROVISIONAL: bandera fija de España, igual que en BoardWeek. */}
          <img
            src={spainFlag}
            alt="ES"
            className="w-3 h-3 rounded-full shrink-0 object-cover"
          />
          <span className="text-[9px] font-bold leading-tight truncate">
            {tour.operatorName ?? "Sin operador"}
          </span>
        </div>
        <span className="text-[8px] sm:text-[8.5px] font-black bg-white/25 rounded px-1 py-px shrink-0 mx-auto sm:mx-0 sm:ml-auto leading-tight">
          {tour.period}
        </span>
      </div>

      {/* Línea 2 (desde sm): tipo de tour + estado */}
      <div className="hidden sm:flex items-center justify-between gap-1 w-full min-w-0">
        <span className="text-[9.5px] font-medium truncate leading-tight opacity-90 min-w-0 flex-1">
          {tour.tourType ?? "—"}
        </span>
        {tour.status && (
          <TourStatusBadge
            status={tour.status}
            iconOnly
            size="sm"
            className="ring-1 ring-white/80"
          />
        )}
      </div>
    </Tag>
  );
}