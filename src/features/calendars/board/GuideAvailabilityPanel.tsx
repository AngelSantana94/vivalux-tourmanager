import {
  eventProviderColor,
  eventProviderGradient,
  periodLabel,
  providerCardStyle,
  TourStatusBadge,
  type CalendarEvent,
} from "../../../shared/domain/tours";
import CollapsibleSection from "../../../shared/ui/CollapsibleSection";
import type { Period } from "./day/types";
import { assignedLabel, countGuides, formatDay } from "./dayGuides";
import GuideCard from "./GuideCard";
import { useDayGuides } from "./useDayGuides";

// ─── COMPONENTE ─────────────────────────────────────────────────────────────

interface GuideAvailabilityPanelProps {
  selectedDate: string;
  events: CalendarEvent[];
}

export default function GuideAvailabilityPanel({
  selectedDate,
  events,
}: GuideAvailabilityPanelProps) {
  const {
    loading,
    error,
    groups,
    availableCards,
    availabilityByGuide,
    avatars,
  } = useDayGuides(selectedDate, events);

  // ── Render de una batería de asignados ─────────────────────────────────
  // Cada tour va en su propio bloque con el color de su proveedor (el mismo
  // que la tarjeta del calendario) y la cabecera "Operador · Tipo · ID".

  function renderAssigned(period: Period, title: string) {
    const tours = groups[period];

    return (
      <CollapsibleSection title={title} count={countGuides(tours)}>
        {tours.length === 0 ? (
          <p className="px-1 py-2 text-xs opacity-50">Ningún guía asignado.</p>
        ) : (
          tours.map(({ event, guides }) => {
            const operatorName =
              (event.meta?.operatorName as string | null) ?? "Sin operador";
            const status = (event.meta?.status as string | undefined) ?? null;
            const color = eventProviderColor(event.meta);

            return (
              <div
                key={event.id}
                className="flex flex-col gap-1.5 rounded-xl p-2 shadow-xs"
                style={providerCardStyle(
                  (event.meta?.providerName as string | null) ?? null,
                  color,
                  (event.meta?.sheetSource as string | null) ?? null,
                  eventProviderGradient(event.meta),
                )}
              >
                {/* Operador · Tipo ........ estado del tour */}
                <div className="flex items-center justify-between gap-2 px-1">
                  <p className="text-[11px] font-semibold text-white truncate min-w-0">
                    <span className="font-bold">{operatorName}</span>
                    {" · "}
                    {event.tour || "Sin tipo"}
                  </p>
                  {status && (
                    <TourStatusBadge
                      status={status}
                      size="sm"
                      className="ring-1 ring-white/80 shrink-0"
                    />
                  )}
                </div>

                {guides.map(({ guide, role, assignment }) => (
                  <GuideCard
                    key={`${event.id}-${role}`}
                    name={guide.name}
                    availabilityLabel={assignedLabel(guide.id, loading, availabilityByGuide)}
                    role={role}
                    status={assignment?.status ?? null}
                    photoUrl={avatars[guide.id] ?? null}
                  />
                ))}
              </div>
            );
          })
        )}
      </CollapsibleSection>
    );
  }

  // ── RENDER ─────────────────────────────────────────────────────────────
  // Orden pensado para revisar (igual que el tablero): primero los tours con
  // sus guías (Fullday, AM, PM y sin franja) y, siempre al final, los guías
  // que quedan disponibles.

  return (
    <div className="flex flex-col gap-2 bg-base-100 [html[data-theme='light']_&]:bg-white">
      <p className="px-1 text-xs font-semibold opacity-60 capitalize">
        Guías · {formatDay(selectedDate)}
      </p>

      {/* ── Guías asignados ── */}

      {groups.FULLDAY.length > 0 &&
        renderAssigned("FULLDAY", `Guías asignados ${periodLabel("FULLDAY")}`)}

      {renderAssigned("AM", "Guías asignados AM")}

      {renderAssigned("PM", "Guías asignados PM")}

      {groups.NT.length > 0 &&
        renderAssigned("NT", "Guías asignados sin franja")}

      {/* ── Guías disponibles (siempre al final) ── */}

      <CollapsibleSection
        title="Guías disponibles"
        count={availableCards.length}
      >
        {loading ? (
          <div className="flex justify-center py-3">
            <span className="loading loading-spinner loading-sm" />
          </div>
        ) : error ? (
          <p className="px-1 py-2 text-xs text-error">{error}</p>
        ) : availableCards.length === 0 ? (
          <p className="px-1 py-2 text-xs opacity-50">
            Ningún guía disponible este día.
          </p>
        ) : (
          availableCards.map(({ guide, label }) => (
            <GuideCard
              key={guide.id}
              name={guide.name}
              availabilityLabel={label}
              photoUrl={avatars[guide.id] ?? null}
            />
          ))
        )}
      </CollapsibleSection>
    </div>
  );
}
