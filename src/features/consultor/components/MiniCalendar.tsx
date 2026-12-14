import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import {
  fetchAvailabilityForRange,
  type GuideAvailability,
} from "../../../shared/domain/availability";
import { DIAS, MESES } from "../constants";
import { getCalendarDays, toISODate } from "../dates";

// Calendario de un mes con la disponibilidad marcada por un guía.
export default function MiniCalendar({ guideId }: { guideId: string }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [data, setData] = useState<Record<string, GuideAvailability>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = toISODate(now);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const from = toISODate(new Date(ym.y, ym.m, 1));
    const to = toISODate(new Date(ym.y, ym.m + 1, 0));
    fetchAvailabilityForRange(guideId, from, to)
      .then((d) => !cancelled && setData(d))
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError("No se pudo cargar la disponibilidad.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [guideId, ym.y, ym.m]);

  const days = useMemo(() => getCalendarDays(ym.y, ym.m), [ym.y, ym.m]);

  const move = (delta: number) =>
    setYm((c) => {
      const d = new Date(c.y, c.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={() => move(-1)}
          className="btn btn-ghost btn-circle btn-xs"
          aria-label="Mes anterior"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="text-xs font-bold">
          {MESES[ym.m]} {ym.y}
        </span>
        <button
          onClick={() => move(1)}
          className="btn btn-ghost btn-circle btn-xs"
          aria-label="Mes siguiente"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {error && <p className="text-xs text-error mb-2">{error}</p>}

      <div className="relative rounded-lg border border-base-content/10 overflow-hidden">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-base-100/70">
            <Loader2 size={16} className="animate-spin text-primary" />
          </div>
        )}
        <div className="grid grid-cols-7 bg-base-200/60 border-b border-base-content/10">
          {DIAS.map((d) => (
            <div
              key={d}
              className="py-1 text-center text-[9px] font-semibold opacity-50"
            >
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((date) => {
            const ds = toISODate(date);
            const item = data[ds];
            const inMonth = date.getMonth() === ym.m;
            const tone = !item
              ? ""
              : item.status === "blocked"
                ? "bg-rose-500/15 text-rose-600"
                : item.shift === "FULL"
                  ? "bg-emerald-500/15 text-emerald-600"
                  : "bg-teal-500/15 text-teal-600";
            const tag = !item
              ? ""
              : item.status === "blocked"
                ? "BLOQ"
                : item.shift === "FULL"
                  ? "FULL"
                  : item.shift;
            return (
              <div
                key={ds}
                className={[
                  "h-11 border-b border-r border-base-content/10 p-0.5 flex flex-col items-center justify-between",
                  tone,
                  inMonth ? "" : "opacity-30",
                ].join(" ")}
              >
                <span
                  className={[
                    "text-[10px] font-medium w-4 h-4 flex items-center justify-center rounded-full",
                    ds === today ? "ring-1 ring-primary" : "",
                  ].join(" ")}
                >
                  {date.getDate()}
                </span>
                <span className="text-[8px] font-bold leading-none pb-0.5">
                  {tag}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[10px] opacity-60">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500" /> FULL
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-teal-500" /> AM / PM
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-rose-500" /> Bloqueado
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-base-content/20" /> Sin
          marcar
        </span>
      </div>
    </div>
  );
}
