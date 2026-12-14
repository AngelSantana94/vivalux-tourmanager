import type { MouseEvent } from "react";
import type { GuideAvailability } from "../../../shared/domain/availability";
import GuideTourCard, { type GuideCalendarTour } from "../list/GuideTourCard";
import { availabilityLabel } from "./helpers";

// Una celda del calendario mensual.
//  · Escritorio: fondo suave, texto de disponibilidad y tarjetas de tour.
//  · Móvil: franja de color (mitad de arriba = AM, mitad de abajo = PM, entera
//    = FULL/bloqueado) y una barra por tour. Solo los días con tours o nota
//    abren el modal; los vacíos no reaccionan al toque (así se puede hacer
//    scroll) y admiten pulsación larga para crear una nota.
export default function DayCell({
  date,
  dateString,
  isCurrentMonth,
  isToday,
  isPast,
  isMobile,
  item,
  note,
  dayTours,
  onOpenDay,
  onSelectTour,
  onPressStart,
  onPressEnd,
  onShowBubble,
  onHideBubble,
}: {
  date: Date;
  dateString: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  isMobile: boolean;
  item: GuideAvailability | undefined;
  note: string | undefined;
  dayTours: GuideCalendarTour[];
  onOpenDay: (dateString: string) => void;
  onSelectTour: (tourId: string) => void;
  onPressStart: (dateString: string) => void;
  onPressEnd: () => void;
  onShowBubble: (event: MouseEvent<HTMLElement>, text: string) => void;
  onHideBubble: () => void;
}) {
  const hasEvents = dayTours.length > 0 || !!note;

  const desktopBg = !item
    ? "md:bg-base-100"
    : item.status === "blocked"
      ? "md:bg-rose-500/10"
      : item.shift === "FULL"
        ? "md:bg-emerald-500/10"
        : "md:bg-teal-500/10";

  const overlayColor = !item
    ? ""
    : item.status === "blocked"
      ? "bg-rose-500/30"
      : item.shift === "FULL"
        ? "bg-emerald-500/30"
        : "bg-teal-500/30";

  const overlayPos =
    item && item.status !== "blocked"
      ? item.shift === "AM"
        ? "top-0 h-1/2"
        : item.shift === "PM"
          ? "bottom-0 h-1/2"
          : "inset-y-0"
      : "inset-y-0";

  const accentClass = !item
    ? "bg-base-content/10"
    : item.status === "blocked"
      ? "bg-rose-500"
      : item.shift === "FULL"
        ? "bg-emerald-500"
        : "bg-teal-500";

  const mobileOpens = isMobile && hasEvents;
  const mobileLongPress = isMobile && !hasEvents;

  return (
    <div
      className={[
        "group relative min-h-[62px] min-w-0 overflow-hidden border-b border-r border-base-content/10 p-1 transition-colors md:min-h-[110px] md:p-2",
        desktopBg,
        !isCurrentMonth ? "opacity-35" : "",
        mobileOpens
          ? "cursor-pointer active:brightness-95"
          : isPast
            ? "cursor-default"
            : "md:hover:bg-base-200/30",
        mobileLongPress ? "select-none" : "",
      ].join(" ")}
      title={item ? availabilityLabel(item) : "Sin disponibilidad marcada"}
      onClick={mobileOpens ? () => onOpenDay(dateString) : undefined}
      onPointerDown={mobileLongPress ? () => onPressStart(dateString) : undefined}
      onPointerUp={mobileLongPress ? onPressEnd : undefined}
      onPointerLeave={mobileLongPress ? onPressEnd : undefined}
      onPointerCancel={mobileLongPress ? onPressEnd : undefined}
      onContextMenu={mobileLongPress ? (e) => e.preventDefault() : undefined}
      style={mobileLongPress ? { WebkitTouchCallout: "none" } : undefined}
      onMouseEnter={note ? (event) => onShowBubble(event, note) : undefined}
      onMouseLeave={note ? onHideBubble : undefined}
    >
      {/* Móvil: color de disponibilidad, sin texto */}
      {item && (
        <div
          aria-hidden
          className={`absolute inset-x-0 md:hidden ${overlayPos} ${overlayColor}`}
        />
      )}

      <div className="relative z-10 flex items-start justify-between gap-1">
        <span
          className={[
            "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold md:text-xs md:font-medium",
            isToday ? "ring-2 ring-primary ring-offset-1 ring-offset-base-100" : "",
            !isCurrentMonth ? "text-base-content/40" : "",
          ].join(" ")}
        >
          {date.getDate()}
        </span>

        {/* Móvil: el punto es solo para las notas */}
        {note && (
          <span
            className="mr-0.5 mt-1 h-2 w-2 shrink-0 rounded-full bg-sky-500 md:hidden"
            aria-label="Tiene nota"
          />
        )}

        {/* Escritorio: punto de nota + punto de estado */}
        <div className="mt-0.5 hidden items-center gap-1 md:flex">
          {note && (
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-sky-500"
              aria-label="Tiene nota"
            />
          )}

          {item && (
            <span
              className={["h-2 w-2 shrink-0 rounded-full", accentClass].join(" ")}
            />
          )}
        </div>
      </div>

      {/* Móvil: una barra por tour (máx. 3) */}
      {dayTours.length > 0 && (
        <div className="absolute inset-x-1 bottom-1 z-10 flex flex-col gap-[3px] md:hidden">
          {dayTours.slice(0, 3).map((t) => (
            <span key={t.id} className="h-1.5 rounded-full bg-indigo-600" />
          ))}
          {dayTours.length > 3 && (
            <span className="text-center text-[8px] font-bold leading-none text-indigo-600">
              +{dayTours.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Escritorio: texto de disponibilidad y tarjetas */}
      <div className="hidden md:block">
        {item && (
          <div className="mt-2">
            <div
              className={[
                "rounded-md px-1.5 py-1 text-[10px] font-semibold leading-tight",
                item.status === "blocked"
                  ? "text-rose-600 dark:text-rose-300"
                  : item.shift === "FULL"
                    ? "text-emerald-600 dark:text-emerald-300"
                    : "text-teal-600 dark:text-teal-300",
              ].join(" ")}
            >
              {item.status === "blocked"
                ? "BLOQUEADO"
                : item.shift === "FULL"
                  ? "FULL"
                  : item.shift}
            </div>
          </div>
        )}

        {dayTours.length > 0 && (
          <div className="mt-1.5 flex flex-col gap-1">
            {dayTours.map((t) => (
              <GuideTourCard
                key={t.id}
                tour={t}
                isPast={isPast}
                onSelect={() => onSelectTour(t.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
