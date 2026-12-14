// Contenido desplegado del panel de facturación de un guía.
import { AlertTriangle, Loader2 } from "lucide-react";
import {
  rateToOverride,
  type BillingTour,
  type GuideLine,
  type RateEntry,
  type RateOverride,
} from "../../../shared/domain/billing";
import { eur, rateKey, rateLabel, sourceLabel } from "./guideBillingFormat";

const tile =
  "flex flex-col gap-0.5 rounded-xl border border-base-content/8 bg-base-100 [html[data-theme='light']_&]:bg-white px-3 py-2.5 min-w-0";
const tileLabel =
  "text-[10px] font-bold uppercase tracking-[0.08em] opacity-45";

export default function GuideBillingDetails({
  tour,
  line,
  loading,
  error,
  cancelled,
  readOnly,
  scopeOptions,
  scopeValue,
  rates,
  override,
  saving,
  saveError,
  onScopeChange,
  onRateChange,
}: {
  tour: BillingTour | null;
  line: GuideLine | null;
  loading: boolean;
  error: string | null;
  cancelled: boolean;
  readOnly: boolean;
  scopeOptions: { key: string; label: string }[];
  scopeValue: string;
  rates: RateEntry[];
  override: RateOverride | null;
  saving: boolean;
  saveError: string | null;
  onScopeChange: (value: string) => void;
  onRateChange: (key: string) => void;
}) {
  // Siempre visible para la admin cuando el guía cobra en este tour.
  const showRatePicker = !readOnly && !!line;

  return (
    <div className="flex flex-col gap-3 px-3 sm:px-5 pt-1 pb-4">
      {cancelled ? (
        <span className="text-xs opacity-60">
          Tour cancelado: no se factura.
        </span>
      ) : error ? (
        <span className="text-xs font-semibold text-error">{error}</span>
      ) : loading ? (
        <span className="flex items-center gap-2 text-xs opacity-50">
          <Loader2 size={13} className="animate-spin" />
          Calculando...
        </span>
      ) : !tour || !line ? (
        <span className="text-xs opacity-50">
          {readOnly
            ? "No cobras en este tour."
            : "Este guía no cobra en este tour."}
        </span>
      ) : (
        <>
          {/* Resultado: cuatro fichas */}
          <dl className="grid grid-cols-2 gap-2">
            <div className={tile}>
              <dt className={tileLabel}>Tarifa</dt>
              <dd className="text-sm font-semibold truncate">
                {sourceLabel(line)}
              </dd>
            </div>

            <div className={tile}>
              <dt className={tileLabel}>Forma de cobro</dt>
              <dd className="text-sm font-semibold">
                {line.fin.rated
                  ? line.fin.invoiced
                    ? "Factura"
                    : "Efectivo"
                  : "Sin tarifa"}
              </dd>
            </div>

            <div className={`${tile} ring-1 ring-emerald-500/25`}>
              <dt className={tileLabel}>
                {readOnly ? "Cobras" : "Cobra el guía"}
              </dt>
              <dd className="text-base font-extrabold tabular-nums">
                {line.fin.rated ? eur.format(line.fin.guide) : "—"}
              </dd>
            </div>

            <div className={tile}>
              <dt className={tileLabel}>Comisión</dt>
              <dd className="text-sm font-semibold">
                {!line.fin.rated
                  ? "—"
                  : line.fin.commission !== null
                    ? `Entrega ${eur.format(line.fin.commission)}`
                    : "No entrega (factura)"}
              </dd>
            </div>
          </dl>

          {!line.counted && (
            <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-700">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              Ya contado en {line.countedIn ?? "otro tour"}: aquí no suma.
            </p>
          )}

          {/* Alcance (solo admin, y solo FULLDAY con 2 o más ciudades) */}
          {!readOnly &&
            (scopeOptions.length > 0 ? (
              <label className="flex flex-col gap-1">
                <span className={tileLabel}>Alcance del guía</span>
                <select
                  value={scopeValue}
                  disabled={saving}
                  onChange={(e) => onScopeChange(e.target.value)}
                  className="select select-bordered select-sm min-h-10 w-full rounded-xl bg-base-100"
                >
                  <option value="all">Ambas ciudades (FULLDAY completo)</option>
                  {scopeOptions.map((o) => (
                    <option key={o.key} value={o.key}>
                      Solo {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              tour.period === "FULLDAY" && (
                <p className="text-[11px] opacity-45">
                  FULLDAY de una sola ciudad: se factura completo.
                </p>
              )
            ))}

          {!readOnly && line.scopeStale && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-700">
              El alcance guardado ya no coincide con las ciudades del tour. Se
              está facturando el FULLDAY completo: revísalo.
            </p>
          )}

          {!readOnly && line.overrideMissing && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-700">
              La tarifa manual guardada ya no existe en el Directorio. Se usa la
              automática: elige otra.
            </p>
          )}

          {/* Tarifa manual: siempre disponible para la admin, con todas las
                  tarifas del operador. "Automática" quita la manual. */}
          {showRatePicker && (
            <label className="flex flex-col gap-1">
              <span className={tileLabel}>
                {line.fin.rated
                  ? "Tarifa manual"
                  : "Sin tarifa: elige una del operador"}
              </span>
              <select
                value={override ? rateKey(override) : ""}
                disabled={saving || rates.length === 0}
                onChange={(e) => onRateChange(e.target.value)}
                className="select select-bordered select-sm min-h-10 w-full rounded-xl bg-base-100"
              >
                <option value="">
                  {rates.length === 0
                    ? "Este operador no tiene tarifas"
                    : "Automática"}
                </option>
                {rates.map((r) => (
                  <option
                    key={rateKey(rateToOverride(r))}
                    value={rateKey(rateToOverride(r))}
                  >
                    {rateLabel(r)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {saving && (
            <span className="flex items-center gap-2 text-xs opacity-50">
              <Loader2 size={13} className="animate-spin" />
              Guardando...
            </span>
          )}
          {saveError && (
            <span className="text-xs font-semibold text-error">
              {saveError}
            </span>
          )}
        </>
      )}
    </div>
  );
}
