import type { MouseEvent } from "react";
import { ChevronLeft, ChevronRight, Clock, Loader2 } from "lucide-react";
import type { GuideAvailability } from "../../../shared/domain/availability";
import type { GuideMonthStats } from "../../metrics";
import type { GuideCalendarTour } from "../list/GuideTourCard";
import { toDateString } from "./calendar.utils";
import { DIAS, MESES } from "./constants";
import DayCell from "./DayCell";
import type { CalendarCursor } from "./types";

// Cuerpo de la sección de disponibilidad: navegación del mes, métricas, error,
// leyenda, rejilla de 42 días y nota informativa.
export default function MonthCalendar({
  calendarDate,
  days,
  today,
  isMobile,
  availability,
  loading,
  error,
  onRetry,
  notes,
  toursByDate,
  monthStats,
  onPrev,
  onNext,
  onOpenDay,
  onSelectTour,
  onPressStart,
  onPressEnd,
  onShowBubble,
  onHideBubble,
}: {
  calendarDate: CalendarCursor;
  days: Date[];
  today: string;
  isMobile: boolean;
  availability: Record<string, GuideAvailability>;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  notes: Record<string, string>;
  toursByDate: Record<string, GuideCalendarTour[]>;
  monthStats: GuideMonthStats | null;
  onPrev: () => void;
  onNext: () => void;
  onOpenDay: (dateString: string) => void;
  onSelectTour: (tourId: string) => void;
  onPressStart: (dateString: string) => void;
  onPressEnd: () => void;
  onShowBubble: (event: MouseEvent<HTMLElement>, text: string) => void;
  onHideBubble: () => void;
}) {
  const stats = [
    { label: "Tours del mes", value: monthStats?.total, cls: "text-primary" },
    { label: "Como lead", value: monthStats?.asLead, cls: "text-violet-500" },
    { label: "Como back-up", value: monthStats?.asBackup, cls: "text-sky-500" },
  ];

  return (
    <div className="p-2 md:p-5">
      {/* Navegación */}
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={onPrev}
          className="btn btn-sm btn-ghost btn-circle"
          title="Mes anterior"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div className="text-center">
          <h3 className="text-base font-semibold">
            {MESES[calendarDate.month]} {calendarDate.year}
          </h3>
          <p className="text-xs text-base-content/40">Disponibilidad mensual</p>
        </div>

        <button
          type="button"
          onClick={onNext}
          className="btn btn-sm btn-ghost btn-circle"
          title="Mes siguiente"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Métricas del mes */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-base-content/10 bg-base-200/40 px-3 py-2 text-center"
          >
            <div className={`text-xl font-black tabular-nums ${stat.cls}`}>
              {stat.value ?? "—"}
            </div>
            <div className="text-[10px] uppercase tracking-wide text-base-content/50">
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="btn btn-xs btn-ghost text-error"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Leyenda */}
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 px-1 text-xs text-base-content/60">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Disponible FULL
        </div>

        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />
          AM / PM
          <span className="md:hidden">(mitad de arriba / abajo)</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          Bloqueado
        </div>

        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
          Con nota
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          <span className="h-1.5 w-4 rounded-full bg-indigo-600" />
          Tour
        </div>

        <div className="hidden items-center gap-1.5 md:flex">
          <span className="h-2.5 w-2.5 rounded-full bg-base-content/20" />
          Sin marcar
        </div>
      </div>

      {/* Rejilla */}
      <div className="relative overflow-hidden rounded-2xl border border-base-content/10">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-base-100/70 backdrop-blur-[2px]">
            <div className="flex items-center gap-2 rounded-xl border border-base-content/10 bg-base-100 px-4 py-3 shadow-lg">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm">Cargando disponibilidad...</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-7 border-b border-base-content/10 bg-base-200/50">
          {DIAS.map((day) => (
            <div
              key={day}
              className="px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-base-content/50 md:px-2 md:text-xs"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((date) => {
            const dateString = toDateString(date);
            return (
              <DayCell
                key={dateString}
                date={date}
                dateString={dateString}
                isCurrentMonth={date.getMonth() === calendarDate.month}
                isToday={dateString === today}
                isPast={dateString < today}
                isMobile={isMobile}
                item={availability[dateString]}
                note={notes[dateString]}
                dayTours={toursByDate[dateString] ?? []}
                onOpenDay={onOpenDay}
                onSelectTour={onSelectTour}
                onPressStart={onPressStart}
                onPressEnd={onPressEnd}
                onShowBubble={onShowBubble}
                onHideBubble={onHideBubble}
              />
            );
          })}
        </div>
      </div>

      {/* Info inferior */}
      <div className="mt-4 flex items-start gap-2 rounded-2xl bg-base-200/50 px-3 py-3 text-xs text-base-content/50">
        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          Los días históricos permanecen visibles para consultar el registro. Las
          nuevas disponibilidades y bloqueos se gestionan mediante los botones
          superiores.
          <span className="md:hidden">
            {" "}
            Toca un día con tours o notas para verlos; mantén pulsado un día
            vacío para añadir una nota.
          </span>
        </p>
      </div>
    </div>
  );
}
