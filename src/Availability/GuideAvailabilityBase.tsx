import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CalendarPlus,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Info,
  HelpCircle,
  StickyNote,
} from "lucide-react";
import {
  fetchAvailabilityForRange,
  fetchGuideIdForCurrentUser,
  fetchNotesForRange,
  type GuideAvailability,
} from "./Services/Availability.adapter";
import AvailabilityPickerModal, {
  type PickerMode,
} from "./AvailabilityPickerModal";
import {
  buildMonthGrid,
  getMonthLabel,
  getWeekdayLabels,
  toISODate,
} from "./Availability.utils";
import LanguageSwitcher from "../i18n/LanguageSwitcher";

const BADGE_CLASS =
  "bg-white px-2 py-1 sm:px-3 sm:py-1.5 rounded-full border border-gray-100 shadow-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap";

// "2026-10-20" → { day: "20", month: "oct" } según el idioma
function splitNoteDate(iso: string, lang: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const month = new Intl.DateTimeFormat(lang, { month: "short" })
    .format(new Date(y, m - 1, d))
    .replace(".", "");
  return { day: String(d), month };
}

export default function GuideAvailabilityBase() {
  const { t, i18n } = useTranslation("availability");
  const lang = i18n.language.slice(0, 2);

  const today = useMemo(() => new Date(), []);
  const todayISO = toISODate(today);

  const [guideId, setGuideId] = useState<string | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(true);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [availability, setAvailability] = useState<
    Record<string, GuideAvailability>
  >({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [pickerMode, setPickerMode] = useState<PickerMode | null>(null);

  const weekdays = useMemo(() => getWeekdayLabels(lang), [lang]);

  useEffect(() => {
    (async () => {
      const id = await fetchGuideIdForCurrentUser();
      setGuideId(id);
      setLoadingGuide(false);
    })();
  }, []);

  const loadMonth = useCallback(async () => {
    if (!guideId) return;
    setLoading(true);
    const start = toISODate(new Date(viewYear, viewMonth, 1));
    const end = toISODate(new Date(viewYear, viewMonth + 1, 0));

    // Si fallan las notas, la disponibilidad se sigue mostrando igual.
    const [map, noteMap] = await Promise.all([
      fetchAvailabilityForRange(guideId, start, end),
      fetchNotesForRange(guideId, start, end).catch(
        () => ({}) as Record<string, string>,
      ),
    ]);

    setAvailability(map);
    setNotes(noteMap);
    setLoading(false);
  }, [guideId, viewYear, viewMonth]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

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

  // Totales del mes cargado
  const stats = useMemo(() => {
    let availableCount = 0;
    let blockedCount = 0;

    Object.values(availability).forEach(({ status }) => {
      if (status === "available") availableCount++;
      if (status === "blocked") blockedCount++;
    });

    return { availableCount, blockedCount };
  }, [availability]);

  // Notas del mes, ordenadas por fecha
  const noteList = useMemo(
    () => Object.entries(notes).sort(([a], [b]) => a.localeCompare(b)),
    [notes],
  );

  const cells = buildMonthGrid(viewYear, viewMonth);

  if (loadingGuide) {
    return (
      <div className="flex items-center justify-center h-64">
        <span className="loading loading-spinner text-[var(--primary)]" />
      </div>
    );
  }

  if (!guideId) {
    return (
      <div className="p-4 max-w-lg mx-auto text-center py-16 opacity-60">
        <p className="text-sm">{t("page.noGuide")}</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl lg:max-w-5xl mx-auto px-0 sm:px-3 py-2 sm:py-4 flex flex-col gap-3 sm:gap-4 text-gray-800">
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
          onClick={() => setPickerMode("available")}
          className="btn bg-[#00a86b] hover:bg-[#008f5b] text-white border-none rounded-xl text-[11px] sm:text-xs font-medium h-14 sm:h-10 min-h-0 flex-nowrap flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 shadow-sm"
        >
          <CalendarPlus size={16} className="shrink-0" />
          <span className="leading-tight text-center">{t("actions.add")}</span>
        </button>

        <button
          onClick={() => setPickerMode("note")}
          className="btn bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 rounded-xl text-[11px] sm:text-xs font-medium h-14 sm:h-10 min-h-0 flex-nowrap flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 shadow-sm"
        >
          <StickyNote size={16} className="shrink-0 text-sky-500" />
          <span className="leading-tight text-center">{t("actions.note")}</span>
        </button>

        <button
          onClick={() => setPickerMode("blocked")}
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

      {/* ── CALENDARIO + NOTAS (lado a lado desde lg, apilados antes) ── */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)] lg:items-start lg:justify-center">
        <div className="bg-white border-y sm:border border-gray-200/80 rounded-none sm:rounded-2xl px-1 py-3 sm:p-5 shadow-sm relative w-full">
          {loading && (
            <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] sm:rounded-2xl flex items-center justify-center z-10">
              <span className="loading loading-spinner loading-sm text-[#00a86b]" />
            </div>
          )}

          {/* NAVEGACIÓN MES */}
          <div className="flex items-center justify-between mb-4 px-2">
            <button
              onClick={prevMonth}
              aria-label={t("calendar.prevMonth")}
              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="font-bold text-base text-gray-800 tracking-tight">
              {getMonthLabel(lang, viewYear, viewMonth)}
            </div>

            <button
              onClick={nextMonth}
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
              const dayAvailability = availability[iso];
              const status = dayAvailability?.status;
              const shift = dayAvailability?.shift;
              const isToday = iso === todayISO;
              const hasNote = iso in notes;

              return (
                <div
                  key={iso}
                  className={[
                    "h-9 sm:h-11 rounded-xl text-xs font-medium flex flex-col items-center justify-center transition-all cursor-pointer relative",
                    status === "available" && shift === "FULL"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60 hover:bg-emerald-100"
                      : "",

                    status === "available" && shift !== "FULL"
                      ? "bg-teal-50 text-teal-800 border border-teal-200/60 hover:bg-teal-100"
                      : "",

                    status === "blocked"
                      ? "bg-rose-50 text-rose-800 border border-rose-200/60 hover:bg-rose-100"
                      : "",

                    !status
                      ? "bg-gray-50/70 text-gray-700 hover:bg-gray-100/80 border border-transparent"
                      : "",

                    isToday ? "ring-1 ring-gray-400" : "",
                  ].join(" ")}
                >
                  <span className="leading-none">{date.getDate()}</span>

                  {/* Punto azul: el día tiene nota (independiente del estado) */}
                  {hasNote && (
                    <span
                      className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-sky-500"
                      aria-label={t("notes.hasNote")}
                    />
                  )}

                  {status === "available" && (
                    <span
                      className={[
                        "text-[8px] font-semibold flex items-center gap-0.5 mt-0.5 scale-90",
                        shift === "FULL" ? "text-emerald-700" : "text-teal-700",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "w-1.5 h-1.5 rounded-full shrink-0",
                          shift === "FULL" ? "bg-emerald-500" : "bg-teal-500",
                        ].join(" ")}
                      />

                      <span className="hidden sm:inline">
                        {shift === "AM"
                          ? t("status.availableAM")
                          : shift === "PM"
                            ? t("status.availablePM")
                            : t("status.available")}
                      </span>
                    </span>
                  )}

                  {status === "blocked" && (
                    <span className="text-[8px] text-rose-700 font-semibold flex items-center gap-0.5 mt-0.5 scale-90">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                      <span className="hidden sm:inline">
                        {t("status.blocked")}
                      </span>
                    </span>
                  )}
                </div>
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

        {/* ── NOTAS DEL MES ── */}
        <aside className="bg-white border-y sm:border border-gray-200/80 rounded-none sm:rounded-2xl px-3 py-3 sm:p-5 shadow-sm w-full">
          <div className="mb-3 flex items-center gap-2">
            <StickyNote size={16} className="text-sky-500" />
            <h2 className="text-sm font-bold text-gray-800 tracking-tight">
              {t("notes.title")}
            </h2>
            {noteList.length > 0 && (
              <span className="ml-auto rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                {noteList.length}
              </span>
            )}
          </div>

          {noteList.length === 0 ? (
            <p className="py-4 text-center text-xs text-gray-400">
              {t("notes.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2 lg:max-h-[36rem] lg:overflow-y-auto">
              {noteList.map(([iso, text]) => {
                const { day, month } = splitNoteDate(iso, lang);
                return (
                  <li
                    key={iso}
                    className="flex overflow-hidden rounded-xl border border-gray-200/80 bg-gray-50/60"
                  >
                    {/* Fecha: ~18 % de la tarjeta */}
                    <div className="flex w-[18%] min-w-[3.5rem] shrink-0 flex-col items-center justify-center border-r border-gray-200/80 bg-sky-50/70 py-2">
                      <span className="text-xl font-black leading-none text-sky-800">
                        {day}
                      </span>
                      <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-700">
                        {month}
                      </span>
                    </div>

                    {/* Nota: el resto */}
                    <p className="flex-1 whitespace-pre-wrap break-words px-3 py-2 text-sm leading-snug text-gray-700">
                      {text}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      {pickerMode && (
        <AvailabilityPickerModal
          guideId={guideId}
          mode={pickerMode}
          onClose={() => setPickerMode(null)}
          onSaved={loadMonth}
        />
      )}
    </div>
  );
}
