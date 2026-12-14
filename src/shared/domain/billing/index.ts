// API pública del dominio de facturación. Las reglas (qué tarifa corresponde,
// quién cobra qué) son puras y leen las tarifas de un almacén que se rellena
// con setOperatorRates(fetchRateEntries()) antes de calcular nada.
//
// Cómo se cobra, en resumen (detalle en cada archivo):
//   · rates.ts        almacén de tarifas y búsqueda de la tarifa de un tour.
//   · finance.ts      importes de UN guía en UN tour (tarifa manual > alcance
//                     de ciudad > tarifa del tour).
//   · monthBilling.ts un cobro por guía, día y franja; totales por tour.
//   · cities.ts / hours.ts / invoicing.ts   lectura del texto libre del tour.

export * from "./types";
export {
  BILL_BACKUPS,
  RADIO_PRICE,
  SLOT_PREFERENCE,
  TYPE_RATES_FROM,
} from "./constants";
export {
  canonCity,
  cityKeys,
  cityLabel,
  fulldayScopeOptions,
  normalize,
} from "./cities";
export { HOURS_ALIASES } from "./hours";
export { detectInvoicing, parseInvoiceFlag } from "./invoicing";
export {
  findRate,
  getOperatorRates,
  getRadioPrice,
  getRadioRate,
  getRateEntries,
  setOperatorRates,
} from "./rates";
export { getGuideFinance, getTourFinance, rateToOverride } from "./finance";
export { buildMonthBilling, slotKeyOf } from "./monthBilling";

export {
  fetchBillingGuides,
  fetchBillingViewer,
  fetchDayBillingTours,
  fetchMonthTours,
  setGuideBilling,
} from "./billing.adapter";
export { fetchRateEntries } from "./billingRates.adapter";
