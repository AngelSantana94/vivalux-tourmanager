import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  CalendarX,
  StickyNote,
} from "lucide-react";
import {
  buildMonthGrid,
  getMonthLabel,
  getWeekdayLabels,
} from "../../../shared/utils/date";
import type { PickerMode } from "../types";
import DayNoteModal from "./DayNoteModal";
import PickerCalendarGrid from "./PickerCalendarGrid";
import ShiftSelector from "./ShiftSelector";
import { useAvailabilityPicker } from "./useAvailabilityPicker";

interface AvailabilityPickerModalProps {
  guideId: string;
  mode: PickerMode;
  onClose: () => void;
  onSaved: () => void;
}

export default function AvailabilityPickerModal({
  guideId,
  mode,
  onClose,
  onSaved,
}: AvailabilityPickerModalProps) {
  const { t, i18n } = useTranslation("availability");
  const lang = i18n.language.slice(0, 2);
  const p = useAvailabilityPicker({ guideId, mode, onClose, onSaved });
  const { isNote, isAvailable, visible, viewYear, viewMonth } = p;

  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);
  const cells = buildMonthGrid(viewYear, viewMonth);

  const confirmClass = isNote
    ? "bg-sky-600 hover:bg-sky-700"
    : isAvailable
      ? "bg-emerald-600 hover:bg-emerald-700"
      : "bg-error hover:bg-error/90";

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-0 md:p-4">
      <div
        className={[
          "absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200",
          visible ? "opacity-100" : "opacity-0",
        ].join(" ")}
        onClick={p.handleClose}
      />

      {/* Columna flex con altura máxima = pantalla: nada se corta y no hay scroll.
          El único bloque elástico es la rejilla del calendario. */}
      <div
        className={[
          "relative w-full h-full md:h-auto md:max-h-[calc(100dvh_-_2rem)] md:max-w-md",
          "bg-base-100 shadow-2xl flex flex-col",
          "md:rounded-2xl transform transition-all duration-300 ease-out",
          visible ? "opacity-100 scale-100" : "opacity-0 scale-95",
        ].join(" ")}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-base-content/10 shrink-0">
          <button
            onClick={p.handleClose}
            className="btn btn-ghost btn-circle btn-sm"
            aria-label={t("picker.back")}
          >
            <ArrowLeft size={18} />
          </button>
          <div className="flex items-center gap-2">
            {isNote ? (
              <StickyNote size={18} className="text-sky-600" />
            ) : isAvailable ? (
              <CalendarCheck size={18} className="text-emerald-600" />
            ) : (
              <CalendarX size={18} className="text-error" />
            )}
            <span className="font-bold text-sm">
              {isNote
                ? t("picker.titleNote")
                : isAvailable
                  ? t("picker.titleAdd")
                  : t("picker.titleBlock")}
            </span>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-3 px-4 py-3">
          <p className="text-xs text-center opacity-60">
            {isNote
              ? t("picker.hintNote")
              : isAvailable
                ? t("picker.hintAvailable")
                : t("picker.hintBlocked")}
          </p>

          {isAvailable && (
            <ShiftSelector
              value={p.selectedShift}
              onChange={p.setSelectedShift}
            />
          )}

          <div className="flex items-center justify-between">
            <button
              onClick={p.prevMonth}
              className="btn btn-ghost btn-circle btn-sm"
              aria-label={t("calendar.prevMonth")}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="font-bold text-sm">
              {getMonthLabel(lang, viewYear, viewMonth)}
            </span>
            <button
              onClick={p.nextMonth}
              className="btn btn-ghost btn-circle btn-sm"
              aria-label={t("calendar.nextMonth")}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase opacity-40">
            {weekdays.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>

          <PickerCalendarGrid
            cells={cells}
            isNote={isNote}
            isAvailable={isAvailable}
            todayISO={p.todayISO}
            selectedDates={p.selectedDates}
            noteOf={p.noteOf}
            onPickNoteDay={p.setNoteDate}
            onToggleDate={p.toggleDate}
          />

          {p.saveError && (
            <p className="text-xs text-center text-error">
              {t("picker.saveError")}
            </p>
          )}

          <button
            type="button"
            onClick={p.handleConfirm}
            disabled={p.confirmDisabled}
            className={[
              "btn w-full disabled:opacity-40 text-white border-none",
              confirmClass,
            ].join(" ")}
          >
            {p.saving ? (
              <span className="loading loading-spinner loading-sm" />
            ) : isNote ? (
              t("picker.confirmNotes", { total: p.changedDates.length })
            ) : (
              t("picker.confirm", { total: p.selectedDates.size })
            )}
          </button>
        </div>
      </div>

      {/* Modal de nota: se abre solo al tocar un día en modo nota */}
      {isNote && p.noteDate && (
        <DayNoteModal
          key={p.noteDate}
          dateISO={p.noteDate}
          initialText={p.noteOf(p.noteDate)}
          onSave={p.saveNoteDraft}
          onDelete={p.deleteNoteDraft}
          onClose={() => p.setNoteDate(null)}
        />
      )}
    </div>
  );
}
