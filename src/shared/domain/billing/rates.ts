import { canonCity, normalize } from "./cities";
import { RADIO_PRICE, TYPE_RATES_FROM } from "./constants";
import { hoursFromText, parseHours, typeMatches } from "./hours";
import { resolveWantsInvoice } from "./invoicing";
import type { RateEntry, RateProduct } from "./types";

// ─── ALMACÉN DE TARIFAS (se rellena desde la base de datos) ───────────────────
// Las tarifas no viven en el código: se editan en Directorio → proveedor →
// Operadores → Tarifas (tabla operator_rates, enlazada por id de operador).
// BillingView las carga una vez con setOperatorRates() antes de pintar nada.
let ALL_RATES: RateEntry[] = [];
let RATES_BY_OPERATOR = new Map<string, RateEntry[]>();

/** Sustituye las tarifas activas. Lo llama BillingView al cargar. */
export function setOperatorRates(entries: RateEntry[]) {
  ALL_RATES = entries;
  const map = new Map<string, RateEntry[]>();
  for (const e of entries) {
    const list = map.get(e.operatorId);
    if (list) list.push(e);
    else map.set(e.operatorId, [e]);
  }
  RATES_BY_OPERATOR = map;
}

/** Todas las tarifas cargadas (para la tabla de solo lectura). */
export const getRateEntries = () => ALL_RATES;

/** Tarifas de un operador (también para el selector manual del admin). */
export const getOperatorRates = (operatorId: string | null): RateEntry[] =>
  operatorId ? (RATES_BY_OPERATOR.get(operatorId) ?? []) : [];

// ─── LAS 6 TARIFAS ANTIGUAS, LEÍDAS COMO CIUDAD + TIPO ────────────────────────
export function rateCity(r: RateEntry): string | null {
  if (r.city) return canonCity(r.city);
  switch (r.product) {
    case "brujas":
    case "night":
      return "brujas";
    case "gante":
      return "gante";
    case "two_cities":
      return "brujas+gante";
    default:
      return null; // any / radio
  }
}

export const rateType = (r: RateEntry): string | null =>
  r.tourType || (r.product === "night" ? "noct" : null);

// ─── BÚSQUEDA POR CIUDAD + TIPO (tours desde TYPE_RATES_FROM) ─────────────────
function findRateByCityAndType(
  list: RateEntry[],
  tourType: string | null,
  city: string | null,
  wantsInvoice: boolean,
  hintText: string | null = null,
): RateEntry | null {
  const tourCity = canonCity(city);
  const type = tourType ?? "";
  const tourHours = parseHours(type);
  const usable = list.filter((r) => r.product !== "radio");

  // Tarifas de la misma ciudad con tipo (para el caso "el tour no dice horas").
  const sameCityTyped = usable.filter(
    (r) => !!tourCity && rateCity(r) === tourCity && !!rateType(r),
  );
  // Las horas son inequívocas si todas las tarifas de esa ciudad con horas
  // tienen las mismas (p. ej. solo existe "Full Day 10 horas").
  const hoursInCity = new Set(
    sameCityTyped
      .map((r) => parseHours(rateType(r)!))
      .filter((h): h is number => h !== null),
  );

  // Horas que dicen las observaciones, solo si el tipo no las dice y solo si
  // hay UNA coincidencia con las horas que existen en las tarifas de la ciudad.
  let noteHours: number | null = null;
  if (tourHours === null && hoursInCity.size > 1) {
    const hits = [...hoursFromText(hintText)].filter((h) => hoursInCity.has(h));
    if (hits.length === 1) noteHours = hits[0];
  }

  const tiers: ((r: RateEntry) => boolean)[] = [
    // 1) ciudad + tipo (horas incluidas)
    (r) =>
      !!tourCity && rateCity(r) === tourCity && !!rateType(r) &&
      typeMatches(rateType(r)!, type),
    // 2) solo ciudad
    (r) => !!tourCity && rateCity(r) === tourCity && !rateType(r),
    // 3) ciudad + tipo ignorando horas: solo si el tour no dice cuántas y la
    //    ciudad tiene una única duración posible.
    (r) =>
      tourHours === null && hoursInCity.size <= 1 &&
      !!tourCity && rateCity(r) === tourCity && !!rateType(r) &&
      typeMatches(rateType(r)!, type, true),
    // 4) ciudad + tipo, con las horas que dicen las observaciones
    (r) =>
      noteHours !== null &&
      !!tourCity && rateCity(r) === tourCity && !!rateType(r) &&
      parseHours(rateType(r)!) === noteHours &&
      typeMatches(rateType(r)!, type, true),
    // 5) Cualquiera
    (r) => r.product === "any" && !r.city,
  ];

  for (const tier of tiers) {
    const hits = usable.filter(tier);
    if (!hits.length) continue;
    return hits.reduce((best, r) => {
      const a = r.invoiced === wantsInvoice ? 0 : 1;
      const b = best.invoiced === wantsInvoice ? 0 : 1;
      if (a !== b) return a < b ? r : best;
      return (rateType(r)?.length ?? 0) > (rateType(best)?.length ?? 0)
        ? r
        : best;
    });
  }
  return null;
}

// ─── BÚSQUEDA POR PRODUCTO (meses anteriores a TYPE_RATES_FROM) ───────────────

// Producto del tour según su tipo + ciudad (texto ya normalizado). "Brujas" es
// el producto por defecto cuando no se nombra ninguna ciudad.
function detectProduct(text: string): Exclude<RateProduct, "any" | "radio"> {
  const brujas = text.includes("brujas") || text.includes("brugge");
  const gante = text.includes("gante");

  if (text.includes("noct")) return "night";
  if ((gante && brujas) || text.includes("ciudades")) return "two_cities";
  if (gante) return "gante";
  return "brujas";
}

// Meses cerrados: comportamiento de siempre, sin observaciones, para no mover
// importes ya cerrados.
function findRateByProduct(
  list: RateEntry[],
  tourType: string | null,
  city: string | null,
): RateEntry | null {
  const text = normalize(`${tourType ?? ""} ${city ?? ""}`);
  const product = detectProduct(text);
  const wantsInvoice = text.includes("factur");
  const wanted: RateProduct[] = product === "night"
    ? ["night", "brujas"]
    : [product];

  let best: RateEntry | null = null;
  let bestScore = Infinity;

  for (const rate of list) {
    const idx = wanted.indexOf(rate.product);
    const rank = idx >= 0 ? idx : rate.product === "any" ? wanted.length : -1;
    if (rank < 0) continue;

    const score = rank * 2 + (rate.invoiced === wantsInvoice ? 0 : 1);
    if (score < bestScore) {
      best = rate;
      bestScore = score;
    }
  }

  return best;
}

// Tarifa de un tour: por id de operador, producto detectado y, si el texto dice
// "factur", se prefiere la de factura (si no, la de efectivo). Un producto
// exacto gana a "Cualquiera". Una nocturna cae a Brujas si el operador no
// tiene tarifa nocturna.
export function findRate(
  operatorId: string | null,
  tourType: string | null,
  city: string | null,
  date?: string | null,
  notes?: string | null,
  toInvoice?: string | null,
  visit?: string | null,
): RateEntry | null {
  if (!operatorId) return null;

  const list = RATES_BY_OPERATOR.get(operatorId);
  if (!list) return null;

  if (date && date >= TYPE_RATES_FROM) {
    // Capas, de la más a la menos fiable (la siguiente solo entra si la
    // anterior no decide):
    //   · tarifa: operador + ciudad, luego tipo de tour, luego observaciones
    //     (horas), ver findRateByCityAndType.
    //   · factura/efectivo: columna Facturar, luego tipo/ciudad, visita y
    //     observaciones. Si nadie dice nada, efectivo (como antes).
    const wantsInvoice = resolveWantsInvoice(
      toInvoice,
      tourType,
      city,
      visit,
      notes,
    );
    return findRateByCityAndType(
      list,
      tourType,
      city,
      wantsInvoice,
      `${visit ?? ""} ${notes ?? ""}`,
    );
  }

  return findRateByProduct(list, tourType, city);
}

// ─── RADIOS ───────────────────────────────────────────────────────────────────

/** Tarifa de UNA radio según SU tipo de cobro. Sin fila para ese tipo: 2 € y el guía se lo queda. */
export function getRadioRate(operatorId: string | null, invoiced = false) {
  const row = operatorId
    ? RATES_BY_OPERATOR.get(operatorId)?.find(
      (r) => r.product === "radio" && r.invoiced === invoiced,
    )
    : undefined;

  if (!row) {
    return { price: RADIO_PRICE, guide: RADIO_PRICE, commission: 0, invoiced };
  }
  return {
    price: row.price,
    guide: row.guide,
    commission: invoiced ? 0 : Math.max(0, row.price - row.guide),
    invoiced,
  };
}

/** Precio de una radio para este operador (o el de por defecto). */
export function getRadioPrice(operatorId: string | null): number {
  if (!operatorId) return RADIO_PRICE;
  const row = RATES_BY_OPERATOR.get(operatorId)?.find(
    (r) => r.product === "radio",
  );
  return row ? row.price : RADIO_PRICE;
}
