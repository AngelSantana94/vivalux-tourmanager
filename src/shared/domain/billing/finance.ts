import { canonCity, cityKeys } from "./cities";
import { wantsInvoiceFor } from "./invoicing";
import { findRate, getOperatorRates, rateCity, rateType } from "./rates";
import type {
  BillingTour,
  GuideBillingSetting,
  GuideFinance,
  RateEntry,
  RateOverride,
  TourFinance,
} from "./types";

// Importes de UN guía en UN tour. Tres fuentes, por orden de prioridad:
// tarifa manual > alcance de ciudad (solo FULLDAY multiciudad) > tarifa del tour.
//
// Dos tipos de tarifa, que se cobran de forma distinta:
//   · EFECTIVO (invoiced = false). El tour-leader paga al guía en efectivo
//     `price`; el guía se queda con `guide` y entrega la comisión
//     (price − guide) a la coordinación.
//   · FACTURA (invoiced = true). Se factura al operador y el guía recibe
//     `price`. La comisión se gestiona internamente: commission = null.
//
// Si el operador o el tour no encajan con nada, el tour sale como "Sin tarifa"
// (importe 0) en vez de inventar un importe.

const NO_RATE: TourFinance = {
  total: 0,
  guide: 0,
  commission: null,
  invoiced: false,
  rated: false,
};

const finOf = (r: RateEntry): TourFinance => ({
  total: r.price,
  guide: r.guide,
  commission: r.commission,
  invoiced: r.invoiced,
  rated: true,
});

// Importes de UN guía en este tour con la tarifa del tour completo.
export function getTourFinance(tour: BillingTour): TourFinance {
  const rate = findRate(
    tour.operatorId,
    tour.tourType,
    tour.city,
    tour.date,
    tour.notes,
    tour.toInvoice,
    tour.visit,
  );
  return rate ? finOf(rate) : NO_RATE;
}

// ─── FULLDAY: ALCANCE POR CIUDAD Y TARIFA MANUAL ──────────────────────────────

/** Clave natural de una tarifa (los id de operator_rates cambian al guardar tarifas). */
export const rateToOverride = (r: RateEntry): RateOverride => ({
  product: r.product,
  city: r.city ?? null,
  tourType: r.tourType ?? null,
  invoiced: r.invoiced,
});

function findOverride(operatorId: string, o: RateOverride): RateEntry | null {
  return (
    getOperatorRates(operatorId).find(
      (r) =>
        r.product === o.product &&
        canonCity(r.city) === canonCity(o.city) &&
        (r.tourType ?? "") === (o.tourType ?? "") &&
        r.invoiced === o.invoiced,
    ) ?? null
  );
}

// Tarifa de UNA sola ciudad (product gante/brujas/city, sin tipo). No adivina:
// si tras filtrar por factura/efectivo sigue habiendo más de una, devuelve null.
function findScopedRate(
  operatorId: string,
  cityKey: string,
  wantsInvoice: boolean,
): RateEntry | null {
  const hits = getOperatorRates(operatorId).filter(
    (r) =>
      r.product !== "radio" &&
      r.product !== "night" &&
      r.product !== "any" &&
      rateCity(r) === cityKey &&
      !rateType(r),
  );
  const preferred = hits.filter((r) => r.invoiced === wantsInvoice);
  const pool = preferred.length ? preferred : hits;
  return pool.length === 1 ? pool[0] : null;
}

/**
 * Importes de UN guía concreto en este tour.
 * Prioridad: tarifa manual > alcance de ciudad (solo FULLDAY multiciudad) >
 * tarifa del tour.
 */
export function getGuideFinance(
  tour: BillingTour,
  guideId: string,
): GuideFinance {
  const base = getTourFinance(tour);
  const plain: GuideFinance = {
    fin: base,
    source: "tour",
    scope: "all",
    scopeStale: false,
    overrideMissing: false,
  };

  const gb: GuideBillingSetting | undefined = tour.guideBilling?.[guideId];
  if (!gb) return plain;

  let overrideMissing = false;
  if (gb.rateOverride && tour.operatorId) {
    const r = findOverride(tour.operatorId, gb.rateOverride);
    if (r) {
      return {
        fin: finOf(r),
        source: "override",
        scope: gb.scope,
        scopeStale: false,
        overrideMissing: false,
      };
    }
    overrideMissing = true; // se borró o cambió la tarifa: vuelve al automático
  }

  if (gb.scope !== "all") {
    const keys = cityKeys(tour.city);
    if (
      tour.period === "FULLDAY" && keys.length >= 2 && keys.includes(gb.scope)
    ) {
      const rate = tour.operatorId
        ? findScopedRate(tour.operatorId, gb.scope, wantsInvoiceFor(tour))
        : null;
      return {
        // Sin match: "Sin tarifa", nunca FULLDAY por defecto.
        fin: rate ? finOf(rate) : NO_RATE,
        source: "scope",
        scope: gb.scope,
        scopeStale: false,
        overrideMissing,
      };
    }
    // El alcance guardado ya no encaja con el tour: vuelve a la tarifa completa.
    return { ...plain, scopeStale: true, overrideMissing };
  }

  return { ...plain, overrideMissing };
}
