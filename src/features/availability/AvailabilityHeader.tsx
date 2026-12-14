import { useTranslation } from "react-i18next";
import { CalendarPlus, CalendarX, Info, StickyNote } from "lucide-react";
import type { PickerMode } from "./types";

const BADGE_CLASS =
  "bg-white px-2 py-1 sm:px-3 sm:py-1.5 rounded-full border border-gray-100 shadow-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap";

interface Props {
  stats: { availableCount: number; blockedCount: number };
  onOpenPicker: (mode: PickerMode) => void;
}

export default function AvailabilityHeader({ stats, onOpenPicker }: Props) {
  const { t } = useTranslation("availability");

  return (
    <>
      {/* ── TÍTULO CON TOOLTIP ── */}
      <div className="text-center px-2 sm:px-0">
        <div className="inline-flex items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
            {t("page.title")}
          </h1>
          <div
            className="tooltip tooltip-bottom sm:tooltip-right cursor-pointer"
            data-tip={t("page.infoTooltip")}
          >
            <Info
              size={16}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            />
          </div>
        </div>
        <p className="text-xs text-gray-500 mt-0.5">{t("page.subtitle")}</p>
      </div>

      {/* ── BOTONES PRINCIPALES: añadir · nota · bloquear ──
          Móvil: los 3 en la misma fila, icono arriba y texto debajo (puede
          ocupar 2 líneas). Desde sm: icono y texto en horizontal. */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 max-w-xl mx-auto w-full px-2 sm:px-0">
        <button
          onClick={() => onOpenPicker("available")}
          className="btn bg-[#00a86b] hover:bg-[#008f5b] text-white border-none rounded-xl text-[11px] sm:text-xs font-medium h-14 sm:h-10 min-h-0 flex-nowrap flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 shadow-sm"
        >
          <CalendarPlus size={16} className="shrink-0" />
          <span className="leading-tight text-center">{t("actions.add")}</span>
        </button>

        <button
          onClick={() => onOpenPicker("note")}
          className="btn bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 rounded-xl text-[11px] sm:text-xs font-medium h-14 sm:h-10 min-h-0 flex-nowrap flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 shadow-sm"
        >
          <StickyNote size={16} className="shrink-0 text-sky-500" />
          <span className="leading-tight text-center">{t("actions.note")}</span>
        </button>

        <button
          onClick={() => onOpenPicker("blocked")}
          className="btn bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-[11px] sm:text-xs font-medium h-14 sm:h-10 min-h-0 flex-nowrap flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 shadow-sm"
        >
          <CalendarX size={16} className="shrink-0 text-rose-500" />
          <span className="leading-tight text-center">
            {t("actions.block")}
          </span>
        </button>
      </div>

      {/* ── BADGES: Disponible y Bloqueado SIEMPRE en la misma fila ── */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-2xl mx-auto w-full text-[11px] sm:text-xs px-1 sm:px-0">
        <div className="flex items-center justify-center gap-1.5 sm:gap-2">
          <div className={BADGE_CLASS}>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="font-medium text-gray-700">
              {t("status.available")}
            </span>
            <span className="hidden sm:inline text-gray-400">·</span>
            <span className="font-semibold text-gray-800">
              {t("stats.days", { count: stats.availableCount })}
            </span>
          </div>

          <div className={BADGE_CLASS}>
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span className="font-medium text-gray-700">
              {t("status.blocked")}
            </span>
            <span className="hidden sm:inline text-gray-400">·</span>
            <span className="font-semibold text-gray-800">
              {t("stats.days", { count: stats.blockedCount })}
            </span>
          </div>
        </div>

        <div className={`${BADGE_CLASS} text-gray-500 font-normal`}>
          <span className="w-2 h-2 rounded-full bg-gray-300" />
          <span>{t("stats.editHint")}</span>
          <div
            className="tooltip tooltip-top sm:tooltip-left cursor-pointer"
            data-tip={t("stats.editTooltip")}
          >
            <Info
              size={14}
              className="text-gray-400 hover:text-gray-600 ml-0.5"
            />
          </div>
        </div>
      </div>
    </>
  );
}
