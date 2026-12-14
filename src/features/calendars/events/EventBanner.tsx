// Cabecera de color: estado, idioma, título, fecha y periodo.
import { Globe } from "lucide-react";
import LanguageFlag from "../../../shared/ui/LanguageFlag";
import {
  TourStatusBadge,
  providerCardStyle,
  type CalendarEvent,
  type TourPeriod,
} from "../../../shared/domain/tours";
import { PERIODS, STATUS_OPTIONS, getProviderColor } from "./constants";
import type { TourStatusState } from "./useTourStatus";

function formatDateOnly(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function EventBanner({
  event,
  language: formLanguage,
  editing,
  isAdmin,
  state,
}: {
  event: CalendarEvent;
  language: string | null;
  editing: boolean;
  isAdmin: boolean;
  state: TourStatusState;
}) {
  const {
    status,
    isFinalized,
    canEditStatus,
    period,
    savingPeriod,
    handlePeriodChange,
    savingStatus,
    handleStatusChange,
  } = state;
  const meta: NonNullable<CalendarEvent["meta"]> = event.meta ?? {};
  const providerColor = getProviderColor(meta.providerId);
  const language = formLanguage ?? meta.language ?? null;

  // El selector solo aparece mientras se está editando.
  const showStatusSelect = editing && canEditStatus;
  // Si el tour tiene un estado que no está en la lista, se añade para que el
  // selector lo muestre bien en vez de saltar a otro.
  const statusOptions = STATUS_OPTIONS.includes(status)
    ? STATUS_OPTIONS
    : [...STATUS_OPTIONS, status];

  return (
    <div
      className="relative px-4 pt-4 pb-3 md:px-5 md:pt-5 md:pb-4 flex flex-col gap-2"
      style={providerCardStyle(
        meta.providerName ?? null,
        providerColor,
        meta.sheetSource ?? null,
      )}
    >
      {/* Estado: etiqueta con icono; selector solo al editar */}
      <div className="absolute top-3 right-4 md:top-4 md:right-5 flex items-center gap-2">
        {showStatusSelect ? (
          <>
            {savingStatus && (
              <span className="loading loading-spinner loading-xs text-white" />
            )}
            <select
              value={status}
              disabled={savingStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              aria-label="Estado del tour"
              className="select select-bordered select-xs font-bold bg-white/90 text-slate-900 disabled:opacity-40"
            >
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </>
        ) : (
          <TourStatusBadge status={status} />
        )}
      </div>

      <div className="flex items-center gap-3">
        {/* Bandera del idioma del tour (dinámica). Sin idioma o idioma
                  desconocido: icono neutro, ya no se asume España. */}
        <div className="w-11 h-11 rounded-full bg-white/15 border border-white/20 flex items-center justify-center shrink-0 overflow-hidden">
          <LanguageFlag
            language={language}
            className="w-full h-full"
            cover
            max={1}
            fallback={<Globe size={20} className="text-white/70" />}
          />
        </div>

        <div className="flex flex-col min-w-0 pr-28 md:pr-24">
          <h1 className="text-lg font-black text-white leading-tight truncate uppercase">
            {event.tour}
          </h1>

          {/* La fecha es solo lectura: no se puede cambiar desde aquí. */}
          <span className="text-sm text-white/70 capitalize">
            {formatDateOnly(event.date)}
          </span>

          <span className="text-[11px] text-white/40 font-mono mt-0.5">
            ID: {meta.serviceId || event.id}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-1">
        <span className="text-[10px] font-bold text-white/60 uppercase tracking-widest">
          Periodo
        </span>

        <select
          value={period}
          disabled={savingPeriod || !isAdmin || isFinalized}
          onChange={(e) => handlePeriodChange(e.target.value as TourPeriod)}
          className="select select-bordered select-xs font-bold bg-white/90 disabled:opacity-40"
        >
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>

        {savingPeriod && (
          <span className="loading loading-spinner loading-xs text-white" />
        )}
      </div>
    </div>
  );
}
