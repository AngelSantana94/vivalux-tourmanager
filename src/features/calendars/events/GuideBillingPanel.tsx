import { useState } from "react";
import { ChevronDown, ChevronUp, Euro } from "lucide-react";
import {
  fulldayScopeOptions,
  getOperatorRates,
  rateToOverride,
  setGuideBilling,
  type RateOverride,
} from "../../../shared/domain/billing";
import GuideBillingDetails from "./GuideBillingDetails";
import { eur, rateKey } from "./guideBillingFormat";
import type { TourBillingPreview } from "./useTourBillingPreview";

/**
 * Admin: ve el cálculo y puede cambiar la tarifa manual (siempre) y el alcance
 * (solo FULLDAY con 2 o más ciudades).
 * Guía (`readOnly`): ve el mismo cálculo de SU línea, sin selectores.
 * Plegado por defecto: el chip de la cabecera ya enseña forma de cobro e importe.
 */
export default function GuideBillingPanel({
  guideId,
  tourId,
  preview,
  cancelled = false,
  readOnly = false,
}: {
  guideId: string;
  tourId: string;
  preview: TourBillingPreview;
  /** Tour cancelado: no se factura, se muestra "Sin facturar" sin calcular. */
  cancelled?: boolean;
  /** Vista del guía: solo lectura, sin selectores ni avisos de gestión. */
  readOnly?: boolean;
}) {
  const { tour, lines, loading, error, reload } = preview;
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const line = lines.find((l) => l.guideId === guideId) ?? null;
  const setting = tour?.guideBilling?.[guideId];
  const override = setting?.rateOverride ?? null;

  const scopeOptions = tour ? fulldayScopeOptions(tour) : [];
  const storedScope = setting?.scope ?? "all";
  const scopeValue = scopeOptions.some((o) => o.key === storedScope)
    ? storedScope
    : "all";

  // Todas las tarifas del operador (menos radios): la admin puede elegir
  // cualquiera. Las reglas de ciudad/alcance solo mandan en la tarifa automática.
  const rates = tour
    ? getOperatorRates(tour.operatorId).filter((r) => r.product !== "radio")
    : [];

  async function save(scope: string, ov: RateOverride | null) {
    if (readOnly) return;
    setSaving(true);
    setSaveError(null);
    try {
      await setGuideBilling(tourId, guideId, scope, ov);
      reload();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  // Al cambiar de alcance se quita la tarifa manual: si no, ganaría siempre y
  // el cambio de alcance no se notaría.
  const onScopeChange = (value: string) => void save(value, null);

  const onRateChange = (key: string) => {
    if (key === "") return void save(scopeValue, null);
    const r = rates.find((x) => rateKey(rateToOverride(x)) === key);
    if (r) void save(scopeValue, rateToOverride(r));
  };

  const summary = cancelled
    ? "Sin facturar"
    : !line
      ? ""
      : !line.fin.rated
        ? "Sin tarifa"
        : `${line.fin.invoiced ? "Factura" : "Efectivo"} · ${eur.format(line.fin.guide)}`;

  // Chip de resumen (cabecera): verde = factura, azul = efectivo, ámbar = sin tarifa.
  const chipTone = cancelled
    ? "bg-slate-200 text-slate-600"
    : !line
      ? ""
      : !line.fin.rated
        ? "bg-amber-100 text-amber-700"
        : line.fin.invoiced
          ? "bg-emerald-100 text-emerald-700"
          : "bg-sky-100 text-sky-700";

  // Bloque a todo el ancho de la fila del guía (mismo px que la fila) y con las
  // esquinas de abajo redondeadas. La cabecera queda plana: es la continuación
  // de la fila del guía.
  return (
    <div className="overflow-hidden rounded-b-2xl bg-base-200/50 [html[data-theme='light']_&]:bg-slate-50 border-t border-base-content/8">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="cursor-pointer flex w-full items-center gap-2.5 px-3 sm:px-5 py-2.5 text-left hover:bg-base-content/[0.03] transition-colors"
      >
        <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-emerald-50 text-emerald-600">
          <Euro size={15} />
        </span>
        <span className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-60 truncate">
          {readOnly ? "Tu facturación" : "Facturación del guía"}
        </span>
        {summary && (
          <span
            className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${chipTone}`}
          >
            {summary}
          </span>
        )}
        <span className={`shrink-0 ${summary ? "" : "ml-auto"}`}>
          {open ? (
            <ChevronUp size={16} className="opacity-45" />
          ) : (
            <ChevronDown size={16} className="opacity-45" />
          )}
        </span>
      </button>

      {open && (
        <GuideBillingDetails
          tour={tour}
          line={line}
          loading={loading}
          error={error}
          cancelled={cancelled}
          readOnly={readOnly}
          scopeOptions={scopeOptions}
          scopeValue={scopeValue}
          rates={rates}
          override={override}
          saving={saving}
          saveError={saveError}
          onScopeChange={onScopeChange}
          onRateChange={onRateChange}
        />
      )}
    </div>
  );
}
