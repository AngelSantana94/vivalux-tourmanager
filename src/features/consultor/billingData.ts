import {
  buildMonthBilling,
  fetchMonthTours,
  fetchRateEntries,
  setOperatorRates,
  type BillingTour,
  type MonthBilling,
} from "../../shared/domain/billing";
import { formatMonth } from "../../shared/utils/format";
import { BILLING_TTL_MS, RATES_TTL_MS } from "./constants";
import { longDate, monthKey, monthsBetween, pad } from "./dates";
import type { BillingRequest } from "./types";

// Datos de facturación para Mila. Usa EXACTAMENTE las reglas de la vista de
// Facturación (buildMonthBilling): titular y back-ups cobran, una sola vez por
// guía, día y franja. Solo tours realizados (regla de fetchMonthTours).

// Las tarifas viven en un almacén global (shared/domain/billing) que
// normalmente rellena BillingView. Mila no puede depender de que esa vista se
// haya abierto antes: sin tarifas todo saldría a 0 € ("Sin tarifa"). Se
// recargan con una caché corta porque se pueden editar en Directorio.
let ratesLoad: { at: number; promise: Promise<void> } | null = null;
export function ensureRates(): Promise<void> {
  if (ratesLoad && Date.now() - ratesLoad.at < RATES_TTL_MS) {
    return ratesLoad.promise;
  }
  const promise = fetchRateEntries()
    .then((entries) => setOperatorRates(entries))
    .catch((err) => {
      ratesLoad = null;
      throw err;
    });
  ratesLoad = { at: Date.now(), promise };
  return promise;
}

// Caché corta por mes para no repetir la consulta cada vez que se repinta.
const billingCache = new Map<
  string,
  { at: number; promise: Promise<BillingTour[]> }
>();
export function loadMonthCached(month: string): Promise<BillingTour[]> {
  const hit = billingCache.get(month);
  if (hit && Date.now() - hit.at < BILLING_TTL_MS) return hit.promise;
  const promise = fetchMonthTours(month).catch((err) => {
    billingCache.delete(month);
    throw err;
  });
  billingCache.set(month, { at: Date.now(), promise });
  return promise;
}

// Facturación de un rango de fechas (puede cruzar meses).
export async function loadBillingRange(
  from: string,
  to: string,
): Promise<MonthBilling> {
  const months = monthsBetween(from, to);
  await ensureRates();
  const lists = await Promise.all(months.map(loadMonthCached));
  const tours = lists.flat().filter((t) => t.date >= from && t.date <= to);
  return buildMonthBilling(tours);
}

export const r2 = (n: number) => Math.round(n * 100) / 100;

// Resumen de un mes para el JSON de contexto que recibe el modelo.
export function summarizeBilling(
  month: string,
  tours: BillingTour[],
  nameOf: Map<string, string>,
) {
  const mb = buildMonthBilling(tours);
  const porGuia: Record<string, { tours: number; pago_guia_eur: number }> = {};
  const porProveedor: Record<
    string,
    { tours: number; pago_proveedor_eur: number }
  > = {};
  const tot = { facturado: 0, guias: 0, coordinacion: 0 };
  let sinTarifa = 0;

  for (const t of mb.tours) {
    const b = mb.bills.get(t.id);
    if (!b) continue;
    const p = t.providerName ?? "Sin proveedor";
    porProveedor[p] ??= { tours: 0, pago_proveedor_eur: 0 };
    porProveedor[p].tours += 1;
    porProveedor[p].pago_proveedor_eur += b.total;
    tot.facturado += b.total;
    tot.guias += b.guide;
    tot.coordinacion += b.commission ?? 0;
    if (!b.rated) sinTarifa += 1;
  }

  for (const l of mb.lines) {
    if (!l.counted) continue;
    const g = nameOf.get(l.guideId) ?? "guía desconocido";
    porGuia[g] ??= { tours: 0, pago_guia_eur: 0 };
    porGuia[g].tours += 1;
    porGuia[g].pago_guia_eur += l.fin.guide;
  }

  for (const v of Object.values(porGuia)) v.pago_guia_eur = r2(v.pago_guia_eur);
  for (const v of Object.values(porProveedor)) {
    v.pago_proveedor_eur = r2(v.pago_proveedor_eur);
  }

  return {
    mes: month,
    tours_realizados: mb.tours.length,
    tours_sin_tarifa: sinTarifa,
    totales_eur: {
      facturado: r2(tot.facturado),
      pago_a_guias: r2(tot.guias),
      pago_a_proveedores: r2(tot.facturado),
      coordinacion: r2(tot.coordinacion),
    },
    por_guia: porGuia,
    por_proveedor: porProveedor,
  };
}

// Rango de un bloque de facturación (mes completo o fechas).
export function billingRange(r: BillingRequest): { from: string; to: string } {
  if (r.from && r.to) return { from: r.from, to: r.to };
  const month = r.month ?? monthKey(new Date());
  const [y, m] = month.split("-").map(Number);
  return {
    from: `${month}-01`,
    to: `${month}-${pad(new Date(y, m, 0).getDate())}`,
  };
}

export function periodTitle(from: string, to: string): string {
  const month = from.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const last = `${month}-${pad(new Date(y, m, 0).getDate())}`;
  if (from === `${month}-01` && to === last) return formatMonth(month);
  return `${longDate(from)} – ${longDate(to)}`;
}
