import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { fetchNotesForRange } from "../../../shared/domain/availability";
import { getTodayStr } from "../../../shared/utils/date";
import { getCalendarDays, getMonthRange, toDateString } from "./calendar.utils";
import { DIAS, MESES, SURFACE } from "./constants";
import type { CalendarCursor } from "./types";

// ─── ELEGIR EL DÍA PARA UNA NOTA ────────────────────────────────────────────
// Se abre con el botón "Añadir nota" (entre añadir disponibilidad y bloquear
// fechas): un calendario del mes, se toca un día y se abre el modal de la
// nota. Los días que ya tienen nota llevan un punto azul y, al elegirlos, la
// nota se abre para editarla.
export default function NoteDayPickerModal({
  guideId,
  initialYear,
  initialMonth,
  onPick,
  onClose,
}: {
  guideId: string;
  initialYear: number;
  initialMonth: number;
  onPick: (dateISO: string, existingText: string) => void;
  onClose: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [cursor, setCursor] = useState<CalendarCursor>({
    year: initialYear,
    month: initialMonth,
  });
  const [monthNotes, setMonthNotes] = useState<Record<string, string>>({});
  const todayStr = getTodayStr();

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Notas del mes que se está viendo (para marcar los días que ya tienen).
  useEffect(() => {
    let cancelled = false;
    const { from, to } = getMonthRange(cursor.year, cursor.month);
    fetchNotesForRange(guideId, from, to)
      .then((m) => {
        if (!cancelled) setMonthNotes(m);
      })
      .catch(() => {
        if (!cancelled) setMonthNotes({});
      });
    return () => {
      cancelled = true;
    };
  }, [guideId, cursor.year, cursor.month]);

  const days = useMemo(
    () => getCalendarDays(cursor.year, cursor.month),
    [cursor.year, cursor.month],
  );

  function shift(delta: number) {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function finish(action: () => void) {
    setVisible(false);
    setTimeout(action, 220);
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-0 md:p-4">
      <div
        className={`absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        onClick={() => finish(onClose)}
      />

      <div
        className={`relative flex h-full w-full flex-col shadow-2xl transition-all duration-300 ease-out md:h-auto md:max-w-md md:rounded-3xl ${SURFACE} ${
          visible ? "scale-100 opacity-100" : "scale-95 opacity-0"
        }`}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-base-content/10 px-5 py-4">
          <button
            type="button"
            onClick={() => finish(onClose)}
            className="btn btn-ghost btn-circle"
            aria-label="Cerrar"
          >
            <ArrowLeft size={24} />
          </button>

          <div>
            <h2 className="text-xl font-black leading-tight tracking-tight">
              Añadir nota
            </h2>
            <p className="text-xs text-base-content/50">Elige un día</p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 md:flex-none">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shift(-1)}
              className="btn btn-sm btn-ghost btn-circle"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <h3 className="text-base font-semibold">
              {MESES[cursor.month]} {cursor.year}
            </h3>

            <button
              type="button"
              onClick={() => shift(1)}
              className="btn btn-sm btn-ghost btn-circle"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {DIAS.map((day) => (
              <div
                key={day}
                className="py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-base-content/40"
              >
                {day}
              </div>
            ))}

            {days.map((date) => {
              const iso = toDateString(date);

              if (date.getMonth() !== cursor.month) {
                return <div key={iso} />;
              }

              const hasNote = !!monthNotes[iso];
              const isToday = iso === todayStr;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() =>
                    finish(() => onPick(iso, monthNotes[iso] ?? ""))
                  }
                  className={[
                    "relative flex aspect-square items-center justify-center rounded-2xl text-sm font-semibold transition active:scale-95",
                    hasNote
                      ? "bg-sky-50 text-sky-700 hover:bg-sky-100"
                      : "hover:bg-base-200",
                    isToday
                      ? "ring-2 ring-primary ring-offset-1 ring-offset-base-100"
                      : "",
                  ].join(" ")}
                >
                  {date.getDate()}
                  {hasNote && (
                    <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-sky-500" />
                  )}
                </button>
              );
            })}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-base-content/40">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            Los días con punto ya tienen una nota.
          </p>
        </div>
      </div>
    </div>
  );
}
