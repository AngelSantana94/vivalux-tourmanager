import { CalendarDays, Clock3 } from "lucide-react";
import { TOUR_PERIODS, periodLabel } from "../../../../shared/domain/tours";
import { PERIOD_HINT } from "./constants";
import type { AddTourForm } from "./useAddTourForm";

export default function ScheduleFields({ state }: { state: AddTourForm }) {
  const { form, setForm } = state;

  return (
    <>
      {/* FECHA */}
      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <CalendarDays size={14} />
          Fecha
        </label>

        <input
          type="date"
          value={form.date}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              date: e.target.value,
            }))
          }
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />
      </div>

      {/* FRANJA */}
      <div className="lg:col-span-2">
        <label className="mb-2 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Clock3 size={14} />
          Franja horaria
        </label>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TOUR_PERIODS.map((period) => (
            <label
              key={period}
              className={`flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border px-3 transition ${
                form.period === period
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-base-content/10 hover:bg-base-content/5"
              }`}
            >
              <input
                type="radio"
                name="tour-period"
                value={period}
                checked={form.period === period}
                onChange={() =>
                  setForm((current) => ({
                    ...current,
                    period,
                  }))
                }
                className="radio radio-primary radio-sm"
              />

              <span className="flex min-w-0 flex-col leading-tight">
                <span className="font-bold">{periodLabel(period)}</span>
                <span className="text-[10px] opacity-50">
                  {PERIOD_HINT[period]}
                </span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </>
  );
}
