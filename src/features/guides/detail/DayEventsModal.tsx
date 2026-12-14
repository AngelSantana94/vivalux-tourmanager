import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarCheck, Pencil, Plus, StickyNote } from "lucide-react";
import type { GuideAvailability } from "../../../shared/domain/availability";
import GuideTourCard, { type GuideCalendarTour } from "../list/GuideTourCard";
import { parseDateString } from "./calendar.utils";
import { SURFACE } from "./constants";
import { availabilityLabel } from "./helpers";

// ─── PANTALLA COMPLETA DE UN DÍA (solo móvil) ───────────────────────────────
// Se abre al tocar un día con tours o con nota. Desde aquí se abre cada tour
// o se edita la nota.
export default function DayEventsModal({
  dateISO,
  availability,
  tours,
  note,
  isPast,
  onClose,
  onSelectTour,
  onEditNote,
}: {
  dateISO: string;
  availability: GuideAvailability | undefined;
  tours: GuideCalendarTour[];
  note: string | undefined;
  isPast: boolean;
  onClose: () => void;
  onSelectTour?: (tourId: string) => void;
  onEditNote: () => void;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const title = useMemo(() => {
    const label = new Intl.DateTimeFormat("es", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(parseDateString(dateISO));
    return `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
  }, [dateISO]);

  function finish(action: () => void) {
    setVisible(false);
    setTimeout(action, 220);
  }

  const badgeClass = !availability
    ? "bg-base-200 text-base-content/50"
    : availability.status === "blocked"
      ? "bg-rose-500/15 text-rose-600"
      : availability.shift === "FULL"
        ? "bg-emerald-500/15 text-emerald-600"
        : "bg-teal-500/15 text-teal-600";

  return (
    <div className="fixed inset-0 z-[10000] md:hidden">
      <div
        className={`absolute inset-0 bg-black/50 transition-opacity duration-200 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        onClick={() => finish(onClose)}
      />

      <div
        className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out ${SURFACE} ${
          visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"
        }`}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-base-content/10 px-4 py-4">
          <button
            type="button"
            onClick={() => finish(onClose)}
            className="btn btn-ghost btn-circle"
            aria-label="Cerrar"
          >
            <ArrowLeft size={24} />
          </button>

          <div className="min-w-0">
            <h2 className="truncate text-xl font-black leading-tight tracking-tight">
              {title}
            </h2>
            <span
              className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
            >
              {availabilityLabel(availability)}
            </span>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
          {/* Tours */}
          <section className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-base-content/50">
              <CalendarCheck size={14} />
              Tours
              <span className="rounded-full bg-base-200 px-2 py-0.5 text-[10px]">
                {tours.length}
              </span>
            </h3>

            {tours.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-base-content/15 p-4 text-center text-xs text-base-content/40">
                Sin tours este día.
              </p>
            ) : (
              tours.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-base-content/10 bg-base-200/30 p-2"
                >
                  <GuideTourCard
                    tour={t}
                    variant="full"
                    isPast={isPast}
                    onSelect={
                      onSelectTour
                        ? () => finish(() => onSelectTour(t.id))
                        : undefined
                    }
                  />
                </div>
              ))
            )}
          </section>

          {/* Nota */}
          <section className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-base-content/50">
              <StickyNote size={14} />
              Nota
            </h3>

            {note ? (
              <button
                type="button"
                onClick={onEditNote}
                className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-left active:scale-[0.99]"
              >
                <p className="flex-1 whitespace-pre-wrap break-words text-sm text-slate-700">
                  {note}
                </p>
                <Pencil size={15} className="mt-0.5 shrink-0 text-sky-600" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onEditNote}
                className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-sky-300 p-4 text-sm font-bold text-sky-600 active:scale-[0.99]"
              >
                <Plus size={16} />
                Añadir nota
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
