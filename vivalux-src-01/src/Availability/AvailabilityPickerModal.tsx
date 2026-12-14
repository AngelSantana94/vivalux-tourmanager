import { useEffect, useMemo, useState } from "react";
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
  setAvailabilityDays,
  fetchNotesForRange,
  saveDayNotes,
  type AvailabilityStatus,
  type AvailabilityShift,
} from "./Services/Availability.adapter";
import {
  buildMonthGrid,
  getMonthLabel,
  getWeekdayLabels,
  toISODate,
} from "./Availability.utils";
import DayNoteModal from "./DayNoteModal";

// "available" | "blocked" | "note"
export type PickerMode = AvailabilityStatus | "note";

interface AvailabilityPickerModalProps {
  guideId: string;
  mode: PickerMode;
  onClose: () => void;
  onSaved: () => void;
}

const SHIFTS = [
  { value: "AM", labelKey: "picker.shiftAM" },
  { value: "PM", labelKey: "picker.shiftPM" },
  { value: "FULL", labelKey: "picker.shiftFull" },
] as const;

export default function AvailabilityPickerModal({
  guideId,
  mode,
  onClose,
  onSaved,
}: AvailabilityPickerModalProps) {
  const { t, i18n } = useTranslation("availability");
  const lang = i18n.language.slice(0, 2);

  const [visible, setVisible] = useState(false);
  const today = useMemo(() => new Date(), []);
  const todayISO = toISODate(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set());
  const [selectedShift, setSelectedShift] = useState<AvailabilityShift>("FULL");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  // ── Modo nota ──
  // serverNotes: lo que ya hay guardado (se va cargando mes a mes).
  // draft: días que el guía ha tocado en esta sesión; "" = borrar la nota.
  const isNote = mode === "note";
  const [serverNotes, setServerNotes] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [noteDate, setNoteDate] = useState<string | null>(null);

  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Carga las notas del mes que se está viendo (solo en modo nota).
  useEffect(() => {
    if (!isNote) return;

    let cancelled = false;
    const from = toISODate(new Date(viewYear, viewMonth, 1));
    const to = toISODate(new Date(viewYear, viewMonth + 1, 0));

    fetchNotesForRange(guideId, from, to)
      .then((map) => {
        if (!cancelled) setServerNotes((prev) => ({ ...prev, ...map }));
      })
      .catch(() => {
        /* si falla, el calendario sigue usable sin las notas previas */
      });

    return () => {
      cancelled = true;
    };
  }, [isNote, guideId, viewYear, viewMonth]);

  // Nota efectiva de un día: el borrador manda sobre lo guardado.
  const noteOf = (iso: string): string =>
    iso in draft ? draft[iso] : (serverNotes[iso] ?? "");

  // Días cuya nota ha cambiado de verdad respecto a lo guardado.
  const changedDates = useMemo(
    () =>
      Object.keys(draft).filter(
        (d) => (draft[d] ?? "") !== (serverNotes[d] ?? ""),
      ),
    [draft, serverNotes],
  );

  function handleClose() {
    setVisible(false);
    setTimeout(onClose, 220);
  }

  function toggleDate(dateISO: string) {
    setSelectedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateISO)) next.delete(dateISO);
      else next.add(dateISO);
      return next;
    });
  }

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else setViewMonth((m) => m - 1);
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else setViewMonth((m) => m + 1);
  }

  async function handleConfirm() {
    setSaveError(false);
    setSaving(true);

    try {
      if (mode === "note") {
        if (changedDates.length === 0) return;

        const changes: Record<string, string> = {};
        for (const d of changedDates) changes[d] = draft[d];

        await saveDayNotes(guideId, changes);
      } else {
        if (selectedDates.size === 0) return;

        await setAvailabilityDays(
          guideId,
          [...selectedDates],
          mode,
          selectedShift,
        );
      }

      onSaved();
      handleClose();
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  const cells = buildMonthGrid(viewYear, viewMonth);
  const isAvailable = mode === "available";

  const confirmDisabled =
    saving || (isNote ? changedDates.length === 0 : selectedDates.size === 0);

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
        onClick={handleClose}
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
            onClick={handleClose}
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
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-gray-700">
                {t("picker.shiftLabel")}
              </span>

              <div className="grid grid-cols-3 gap-2">
                {SHIFTS.map(({ value, labelKey }) => {
                  const active = selectedShift === value;
                  const full = value === "FULL";
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setSelectedShift(value)}
                      className={[
                        "h-9 rounded-full border text-xs font-semibold transition-all",
                        full
                          ? active
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                            : "bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                          : active
                            ? "bg-teal-500 text-white border-teal-500 shadow-sm"
                            : "bg-white text-teal-700 border-teal-300 hover:bg-teal-50",
                      ].join(" ")}
                    >
                      {t(labelKey)}
                    </button>
                  );
                })}
              </div>

              <p className="text-[10px] text-center text-gray-400">
                {t("picker.shiftNote")}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between">
            <button
              onClick={prevMonth}
              className="btn btn-ghost btn-circle btn-sm"
              aria-label={t("calendar.prevMonth")}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="font-bold text-sm">
              {getMonthLabel(lang, viewYear, viewMonth)}
            </span>
            <button
              onClick={nextMonth}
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

          {/* Rejilla elástica: ideal 20rem, se encoge hasta 8rem si la pantalla es baja.
              6 filas fijas para que el modal no "salte" entre meses de 5 y 6 semanas. */}
          <div
            className="grid grid-cols-7 gap-1"
            style={{
              flex: "1 1 20rem",
              minHeight: "8rem",
              maxHeight: "24rem",
              gridTemplateRows: "repeat(6, minmax(0, 1fr))",
            }}
          >
            {cells.map((date, i) => {
              if (!date) return <span key={`e-${i}`} />;
              const iso = toISODate(date);
              const isPast = iso < todayISO;

              // En modo nota se puede escribir en cualquier día, también pasado.
              const clickable = isNote || !isPast;
              const isSelected = !isNote && selectedDates.has(iso);
              const hasNote = isNote && noteOf(iso) !== "";

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={!clickable}
                  onClick={() => (isNote ? setNoteDate(iso) : toggleDate(iso))}
                  className={[
                    "relative h-full min-h-0 w-full rounded-lg text-xs font-semibold flex items-center justify-center transition-colors",
                    isSelected
                      ? isAvailable
                        ? "bg-emerald-500 text-white"
                        : "bg-error text-white"
                      : hasNote
                        ? "bg-sky-100 text-sky-900 hover:bg-sky-200"
                        : clickable
                          ? "hover:bg-base-200"
                          : "",
                    isPast && !isNote ? "opacity-25 cursor-not-allowed" : "",
                  ].join(" ")}
                >
                  {date.getDate()}

                  {hasNote && (
                    <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-sky-500" />
                  )}
                </button>
              );
            })}
          </div>

          {saveError && (
            <p className="text-xs text-center text-error">
              {t("picker.saveError")}
            </p>
          )}

          <button
            type="button"
            onClick={handleConfirm}
            disabled={confirmDisabled}
            className={[
              "btn w-full disabled:opacity-40 text-white border-none",
              confirmClass,
            ].join(" ")}
          >
            {saving ? (
              <span className="loading loading-spinner loading-sm" />
            ) : isNote ? (
              t("picker.confirmNotes", { total: changedDates.length })
            ) : (
              t("picker.confirm", { total: selectedDates.size })
            )}
          </button>
        </div>
      </div>

      {/* Modal de nota: se abre solo al tocar un día en modo nota */}
      {isNote && noteDate && (
        <DayNoteModal
          key={noteDate}
          dateISO={noteDate}
          initialText={noteOf(noteDate)}
          onSave={(text) => {
            setDraft((prev) => ({ ...prev, [noteDate]: text.trim() }));
            setNoteDate(null);
          }}
          onDelete={() => {
            setDraft((prev) => ({ ...prev, [noteDate]: "" }));
            setNoteDate(null);
          }}
          onClose={() => setNoteDate(null)}
        />
      )}
    </div>
  );
}
