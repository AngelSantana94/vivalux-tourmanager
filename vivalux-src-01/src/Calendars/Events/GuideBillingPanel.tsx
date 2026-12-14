import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Euro, Loader2 } from "lucide-react";
// ⚠️ AJUSTA "../../Billing" al nombre real de la carpeta de facturación.
import {
  fetchDayBillingTours,
  setGuideBilling,
  type BillingTour,
  type RateOverride,
} from "../../Billing/Services/Billing.adapter";
import { fetchRateEntries } from "../../Billing/Services/BillingRates.adapter";
import {
  buildMonthBilling,
  cityLabel,
  fulldayScopeOptions,
  getOperatorRates,
  getRateEntries,
  rateToOverride,
  setOperatorRates,
  type GuideLine,
  type RateEntry,
} from "../../Billing/BillingRules";

const eur = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});

// ─── HOOK: facturación del día, calculada con las MISMAS reglas que Facturación ─
// Se llama UNA vez en EventBody (admin, o guía asignado al tour) y se reparte a
// cada fila de guía. Con un guía, la RLS de `tours` solo le devuelve sus tours.
export interface TourBillingPreview {
  tour: BillingTour | null;
  lines: GuideLine[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useTourBillingPreview(
  tourId: string,
  date: string,
  enabled: boolean,
  refreshKey: string,
): TourBillingPreview {
  const [tours, setTours] = useState<BillingTour[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadN, setReloadN] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setError(null);

    (async () => {
      try {
        // Las tarifas las carga BillingView; si el usuario llega directo a la
        // ficha del tour, aún no están.
        if (getRateEntries().length === 0) {
          setOperatorRates(await fetchRateEntries());
        }
        const result = await fetchDayBillingTours(date);
        if (!cancelled) setTours(result);
      } catch (err) {
        console.error("Error cargando la facturación del tour:", err);
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo cargar la facturación.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, date, tourId, refreshKey, reloadN]);

  const model = useMemo(
    () => (tours ? buildMonthBilling(tours) : null),
    [tours],
  );

  const tour = model?.tourById.get(tourId) ?? null;
  const lines = useMemo(
    () => model?.lines.filter((l) => l.tourId === tourId) ?? [],
    [model, tourId],
  );

  return {
    tour,
    lines,
    loading: enabled && !tour && !error,
    error,
    reload: () => setReloadN((n) => n + 1),
  };
}

// ─── PANEL ────────────────────────────────────────────────────────────────────
const PRODUCT_LABEL: Record<string, string> = {
  brujas: "Brujas",
  gante: "Gante",
  two_cities: "Dos ciudades",
  night: "Nocturno",
  any: "Cualquiera",
  city: "Ciudad",
};

const rateKey = (o: RateOverride) =>
  `${o.product}|${o.city ?? ""}|${o.tourType ?? ""}|${o.invoiced ? 1 : 0}`;

const rateLabel = (r: RateEntry) =>
  [
    r.city || PRODUCT_LABEL[r.product] || r.product,
    r.tourType,
    r.invoiced ? "Factura" : "Efectivo",
  ]
    .filter(Boolean)
    .join(" · ") + ` — ${eur.format(r.guide)}`;

function sourceLabel(line: GuideLine): string {
  if (line.source === "override") return "Tarifa manual";
  if (line.source === "scope") return `Solo ${cityLabel(line.scope)}`;
  return "Tarifa del tour";
}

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
  // Siempre visible para la admin cuando el guía cobra en este tour.
  const showRatePicker = !readOnly && !!line;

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

  const tile =
    "flex flex-col gap-0.5 rounded-xl border border-base-content/8 bg-base-100 [html[data-theme='light']_&]:bg-white px-3 py-2.5 min-w-0";
  const tileLabel =
    "text-[10px] font-bold uppercase tracking-[0.08em] opacity-45";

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
                      <option value="all">
                        Ambas ciudades (FULLDAY completo)
                      </option>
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
                  El alcance guardado ya no coincide con las ciudades del tour.
                  Se está facturando el FULLDAY completo: revísalo.
                </p>
              )}

              {!readOnly && line.overrideMissing && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-700">
                  La tarifa manual guardada ya no existe en el Directorio. Se
                  usa la automática: elige otra.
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
      )}
    </div>
  );
}