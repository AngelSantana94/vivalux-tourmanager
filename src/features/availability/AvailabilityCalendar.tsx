import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, HelpCircle } from "lucide-react";
import type { GuideAvailability } from "../../shared/domain/availability";
import {
  buildMonthGrid,
  getMonthLabel,
  getWeekdayLabels,
  toISODate,
} from "../../shared/utils/date";
import AvailabilityDayCell from "./AvailabilityDayCell";

interface Props {
  viewYear: number;
  viewMonth: number;
  availability: Record<string, GuideAvailability>;
  notes: Record<string, string>;
  loading: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export default function AvailabilityCalendar({
  viewYear,
  viewMonth,
  availability,
  notes,
  loading,
  onPrev,
  onNext,
}: Props) {
  const { t, i18n } = useTranslation("availability");
  const lang = i18n.language.slice(0, 2);

  const todayISO = toISODate(new Date());
  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);
  const cells = buildMonthGrid(viewYear, viewMonth);

  return (
    <div className="bg-white border-y sm:border border-gray-200/80 rounded-none sm:rounded-2xl px-1 py-3 sm:p-5 shadow-sm relative w-full">
      {loading && (
        <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] sm:rounded-2xl flex items-center justify-center z-10">
          <span className="loading loading-spinner loading-sm text-[#00a86b]" />
        </div>
      )}

      {/* NAVEGACIÓN MES */}
      <div className="flex items-center justify-between mb-4 px-2">
        <button
          onClick={onPrev}
          aria-label={t("calendar.prevMonth")}
          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="font-bold text-base text-gray-800 tracking-tight">
          {getMonthLabel(lang, viewYear, viewMonth)}
        </div>

        <button
          onClick={onNext}
          aria-label={t("calendar.nextMonth")}
          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* DIAS DE LA SEMANA */}
      <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase text-gray-400 mb-2">
        {weekdays.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      {/* GRILLA DE DIAS */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((date, i) => {
          if (!date) return <div key={`e-${i}`} className="h-9 sm:h-11" />;
          const iso = toISODate(date);
          return (
            <AvailabilityDayCell
              key={iso}
              date={date}
              availability={availability[iso]}
              isToday={iso === todayISO}
              hasNote={iso in notes}
            />
          );
        })}
      </div>

      {/* LEYENDA DEL PIE */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-4 pt-3 border-t border-gray-100 justify-center text-[11px] text-gray-600">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          {t("status.available")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          {t("status.blocked")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-gray-300" />
          {t("status.unmarked")}
        </span>
      </div>

      {/* ── BANNER EXPLICATIVO ── */}
      <div className="mt-4 mx-1 sm:mx-0 p-3 bg-emerald-50/40 border border-emerald-100/80 rounded-xl flex items-center gap-3 text-xs text-gray-700">
        <div className="p-1.5 bg-emerald-600 text-white rounded-full shrink-0">
          <HelpCircle size={15} />
        </div>
        <div className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-semibold text-emerald-950">
            {t("how.title")}
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-gray-600">
            {(["step1", "step2", "step3"] as const).map((step, i) => (
              <span key={step} className="flex items-center gap-1">
                {i > 0 && <span className="mr-2">›</span>}
                <b className="w-4 h-4 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center text-[9px]">
                  {i + 1}
                </b>
                {t(`how.${step}`)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
