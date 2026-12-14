import type {
  BillingTour,
  GuideBillingSetting,
  RateOverride,
} from "./Services/Billing.adapter";

// ─── TARIFAS ──────────────────────────────────────────────────────────────────
// Las tarifas ya NO viven en el código: se editan en Directorio → proveedor →
// Operadores → Tarifas (tabla operator_rates, enlazada por id de operador).
// BillingView las carga una vez con setOperatorRates() antes de pintar nada.
//
// Dos tipos de tarifa, que se cobran de forma distinta:
//
//   · EFECTIVO (invoiced = false). El tour-leader paga al guía en efectivo
//       `price`; el guía se queda con `guide` y entrega la comisión
//       (price − guide) a la coordinación.
//   · FACTURA (invoiced = true). Se factura al operador y el guía recibe
//       `price`. La comisión se gestiona internamente: commission = null.
//
// Cada guía asignado (lead y TODOS los back-ups) cobra la tarifa y suma su
// propia comisión, PERO un guía solo cobra una vez por día y franja (AM/PM/NT/
// FULLDAY). Si tiene varios tours en la misma franja, cobra en UNO solo,
// elegido así:
//   1. Por ROL: lead > back-up 1 > back-up 2 > back-up 3.
//   2. A igual rol, el primero de la lista (ver compareEntries).
//   3. El guía puede cambiar a mano el tour principal de esa franja
//      (SlotOverrides); si el cambio no es válido, se vuelve al automático.
// Ver buildMonthBilling.
//
// FULLDAY CON VARIAS CIUDADES (p. ej. "Gante y Brujas"): cada guía puede tener
// un ALCANCE (tabla tour_guide_billing):
//   · 'all'   → cobra la tarifa del tour completo (comportamiento de siempre).
//   · ciudad  → cobra la tarifa de UNA sola ciudad (p. ej. solo Gante).
//   · además, el admin puede fijar a mano una tarifa concreta (override).
// Prioridad en getGuideFinance: tarifa manual > alcance > tarifa del tour.
// Con una sola ciudad, o fuera de FULLDAY, nada cambia.
//
// Si el operador o el tour no encajan con nada, el tour sale como "Sin tarifa"
// (importe 0) en vez de inventar un importe.

/**
 * Precio de UNA radio (€) cuando el operador no tiene fila de radio en el
 * Directorio. El guía se queda con todo (en efectivo): no entrega comisión.
 */
export const RADIO_PRICE = 2;

/** true = cada back-up asignado también cobra y suma comisión. */
export const BILL_BACKUPS = true;

/**
 * Orden de los tours de una misma fecha y franja en las tablas (y desempate
 * entre tours donde el guía tiene el MISMO rol):
 *   true  = primero el que tiene tarifa, luego el finalizado, luego el efectivo
 *           (para no perder la comisión que el guía tiene que entregar) y por
 *           último el ID de servicio.
 *   false = literalmente el primero de la lista (por ID de servicio).
 */
export const SLOT_PREFERENCE = true;

export type RateProduct =
  | "any"
  | "brujas"
  | "gante"
  | "two_cities"
  | "night"
  | "radio"
  | "city";

/** Una tarifa de un operador (una fila de operator_rates). */
export interface RateEntry {
  operatorId: string;
  operatorName: string | null;
  product: RateProduct;
  invoiced: boolean;
  /** Lo que se cobra / se factura por guía y tour (en radio: por radio). */
  price: number;
  /** Lo que recibe el guía (en factura y radio = price). */
  guide: number;
  /** null = factura o radio: no se muestra ni se suma. */
  commission: number | null;
  /** Ciudad de la tarifa (nueva). null = se deduce del producto antiguo. */
  city?: string | null;
  /** Tipo de tour de la tarifa (nueva). Puede incluir la duración: "8h", "10h". */
  tourType?: string | null;
}

// Importes de UN guía en UN tour.
export interface TourFinance {
  total: number;
  guide: number;
  /** null = no se muestra (operador con factura o tour sin tarifa). */
  commission: number | null;
  invoiced: boolean;
  /** false = no hay tarifa para este operador / tour. */
  rated: boolean;
}

// Importes de TODO el tour: la suma de lo que cobra cada guía que cuenta en él.
export interface TourBilling {
  /** Tarifa "base" del tour (la del tour completo, sin alcances). */
  perGuide: TourFinance;
  /** Guías que cobran en este tour (mínimo 1 si el tour no tiene a nadie). */
  guides: number;
  /** Guías asignados que ya cobraron en otro tour de la misma franja. */
  skipped: number;
  total: number;
  guide: number;
  commission: number | null;
  invoiced: boolean;
  /** true = todos los guías que cuentan tienen tarifa. */
  rated: boolean;
}

export type GuideRole = "lead" | "backup";

/** De dónde sale la tarifa de un guía. */
export type RateSource = "tour" | "scope" | "override";

// Una fila guía–tour. `counted` = false cuando ese guía cobra en otro tour
// del mismo día y franja (no suma en nada).
export interface GuideLine {
  tourId: string;
  guideId: string;
  role: GuideRole;
  /** Posición del guía en el tour: 0 = lead, 1 = back-up 1, 2 = back-up 2... */
  roleRank: number;
  /** Importes de ESTE guía (según su alcance / tarifa manual). */
  fin: TourFinance;
  counted: boolean;
  /** ID de servicio del tour en el que sí cobra. */
  countedIn: string | null;
  /** Clave "guía|fecha|franja" (ver slotKeyOf). */
  slot: string;
  /** true = el tour que cobra en esta franja lo eligió el guía a mano. */
  manual: boolean;
  /** 'all' o ciudad a la que está limitado este guía (solo FULLDAY multiciudad). */
  scope: string;
  /** De dónde sale su tarifa: tour completo, alcance de ciudad o manual. */
  source: RateSource;
  /** El alcance guardado ya no coincide con las ciudades del tour. */
  scopeStale: boolean;
  /** La tarifa manual guardada ya no existe en el Directorio. */
  overrideMissing: boolean;
}

export interface MonthBilling {
  /** Tours ordenados por fecha, franja y prioridad (el orden de las tablas). */
  tours: BillingTour[];
  tourById: Map<string, BillingTour>;
  bills: Map<string, TourBilling>;
  lines: GuideLine[];
}

/** Elección manual: clave de franja (slotKeyOf) → id del tour que cobra. */
export type SlotOverrides = Record<string, string>;

export const slotKeyOf = (guideId: string, date: string, period: string) =>
  `${guideId}|${date}|${period}`;

// ─── HELPERS ──────────────────────────────────────────────────────────────────

// Minúsculas, sin tildes ni símbolos: "A&G" → "ag", "Destino 1" → "destino1".
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

// ─── ALMACÉN DE TARIFAS (se rellena desde la base de datos) ───────────────────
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

// ─── BÚSQUEDA ─────────────────────────────────────────────────────────────────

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

// ─── CIUDAD + TIPO (tours desde TYPE_RATES_FROM) ──────────────────────────────
export const TYPE_RATES_FROM = "2026-11-01";

const CITY_ALIASES: Record<string, string> = {
  brujas: "brujas",
  brugge: "brujas",
  bruges: "brujas",
  gante: "gante",
  gent: "gante",
  gand: "gante",
  ghent: "gante",
  amberes: "amberes",
  antwerpen: "amberes",
  antwerp: "amberes",
  anvers: "amberes",
  bruselas: "bruselas",
  brussel: "bruselas",
  brussels: "bruselas",
  bruxelles: "bruselas",
  lovaina: "lovaina",
  leuven: "lovaina",
  malinas: "malinas",
  mechelen: "malinas",
  malines: "malinas",
};

/** "Gante - Brujas", "Gante y Brujas" → ["brujas", "gante"] (claves canónicas, ordenadas). */
export function cityKeys(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const parts = raw
    .replace(/\(.*?\)/g, " ") // "(Opcional Malinas -Lovaina)"
    .replace(/\b(am|pm)\b/gi, " ") // "Bruselas AM"
    .split(/\bdesde\b/i)[0] // "Brujas desde Bruselas" → Brujas
    .split(/[+\-/,&]|\s+y\s+/i);

  const set = new Set<string>();
  for (const p of parts) {
    const k = normalize(p).replace(/\d+$/, ""); // "brujas0" → "brujas"
    if (k) set.add(CITY_ALIASES[k] ?? k);
  }
  return [...set].sort();
}

/** "Gent - Brugge", "Gante y Brujas", "Brujas0" → clave canónica ("brujas+gante", "brujas"). */
export const canonCity = (raw: string | null | undefined): string =>
  cityKeys(raw).join("+");

const CITY_LABELS: Record<string, string> = {
  brujas: "Brujas",
  gante: "Gante",
  amberes: "Amberes",
  bruselas: "Bruselas",
  lovaina: "Lovaina",
  malinas: "Malinas",
};

export const cityLabel = (key: string): string =>
  CITY_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);

/**
 * Ciudades entre las que se puede repartir un FULLDAY. [] si no aplica
 * (no es FULLDAY o solo tiene una ciudad).
 */
export function fulldayScopeOptions(
  tour: Pick<BillingTour, "period" | "city">,
): { key: string; label: string }[] {
  if (tour.period !== "FULLDAY") return [];
  const keys = cityKeys(tour.city);
  return keys.length >= 2
    ? keys.map((key) => ({ key, label: cityLabel(key) }))
    : [];
}

// "8h", "8 H", "8hrs", "8horas", "10 Horas" → 8 / 10. Sin \b al final para que
// "1h30" también cuente (el (?![a-z]) solo evita "8 hotel").
const HOURS_RE = /(\d{1,2})\s*(?:horas?|hrs?|hs|h)(?![a-z])/i;
const HOURS_RE_G = new RegExp(HOURS_RE.source, "gi");
const parseHours = (s: string): number | null => {
  const m = s.match(HOURS_RE);
  return m ? Number(m[1]) : null;
};

// Palabras que describen la franja y no el tipo de tour. Da igual cómo estén
// escritas: "Full Day", "FullDay", "full-day", "Día completo", "Medio día"...
const PERIOD_SRC = "full[\\s_-]*day|d[ií]a[\\s_-]*completo|medio[\\s_-]*d[ií]a";
const PERIOD_WORDS_RE = new RegExp(PERIOD_SRC, "gi");
const HAS_PERIOD_WORD_RE = new RegExp(PERIOD_SRC, "i");

// Texto de un tipo sin horas ni palabras de franja, normalizado (sin espacios,
// tildes, mayúsculas ni símbolos).
const stripType = (s: string) =>
  normalize(s.replace(HOURS_RE_G, " ").replace(PERIOD_WORDS_RE, " "));

// Tarifa "8h" ↔ tour "Visita Gante - 8 horas". Si la tarifa trae horas, tienen
// que coincidir (salvo ignoreHours); el resto del texto (sin horas ni palabras de
// franja), si lo hay, tiene que estar contenido en el tipo del tour.
function typeMatches(
  rateType: string,
  tourType: string,
  ignoreHours = false,
): boolean {
  const rh = parseHours(rateType);
  if (!ignoreHours && rh !== null && rh !== parseHours(tourType)) return false;

  const r = stripType(rateType);
  if (r === "") {
    // Solo horas ("8 horas", "Full Day 10 horas"): ya coinciden. Si el tipo de
    // la tarifa era solo "Full Day" sin horas, el tour tiene que decir algo de
    // franja (Full Day / Día completo / Medio día) o repetir el mismo texto.
    return (
      rh !== null ||
      HAS_PERIOD_WORD_RE.test(tourType) ||
      normalize(tourType).includes(normalize(rateType))
    );
  }
  return stripType(tourType).includes(r);
}

// ─── HORAS DESDE EL TEXTO LIBRE (observaciones / visita) ──────────────────────
// Última capa: el Tipo no dice 8h ni 10h pero las observaciones sí ("Duración:
// 10 horas", "10 hrs servicio guia local"). Es texto libre, así que es más
// estricto que HOURS_RE: no cuenta "13:30 h" (hora del día) ni "13h30", y el
// resultado solo se usa si coincide con unas horas que EXISTEN en las tarifas.
const NOTE_HOURS_RE = /(?<![\d:.,])(\d{1,2})\s*(?:horas?|hrs?)(?![a-z])/gi;

/**
 * Horas del texto → horas de tarifa, para los casos que no coinciden tal cual
 * (p. ej. "9 horas de servicio" se cobra como la de 10: { 9: 10 }). Vacío a
 * propósito: no se adivina nada hasta que la admin diga qué corresponde.
 */
export const HOURS_ALIASES: Record<number, number> = {};

function hoursFromText(text: string | null | undefined): Set<number> {
  const out = new Set<number>();
  if (!text) return out;
  for (const m of text.matchAll(NOTE_HOURS_RE)) {
    const h = Number(m[1]);
    out.add(HOURS_ALIASES[h] ?? h);
  }
  return out;
}

// ─── FORMA DE COBRO (factura / efectivo) ──────────────────────────────────────
// El Tipo del tour casi nunca dice cómo se cobra; suele ir en las observaciones
// ("Se factura", "Cobrar en efectivo"...). Devuelve true = factura, false =
// efectivo, null = no se dice. Lo explícito en tipo/ciudad gana a las notas.
const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const NEGATED_INVOICE_RE = /\b(?:sin|no|nunca)\s+(?:se\s+)?(?:le\s+)?factur/;
const INVOICE_RE = /factur/;
const CASH_RE = /\b(?:efectivo|cash|metalico)\b|cobra(?:r|do)?\s+(?:al|a\s+el|en)\s+(?:el\s+)?guia/;

// Valor de la columna "Facturar" (to_invoice): "Sí", "Factura", "x" → factura;
// "No", "Efectivo" → efectivo; vacío o raro → null (se mira el texto).
export function parseInvoiceFlag(raw: string | null | undefined): boolean | null {
  if (!raw) return null;
  const v = fold(raw).trim();
  if (v === "" || v === "-") return null;
  if (/^(no|false|0|n|efectivo|cash|cobrar)/.test(v)) return false;
  if (/^(si|yes|true|1|x|factur)/.test(v)) return true;
  return detectInvoicing(raw);
}

export function detectInvoicing(
  ...sources: (string | null | undefined)[]
): boolean | null {
  for (const raw of sources) {
    if (!raw) continue;
    const text = fold(raw);

    const cash = [text.search(CASH_RE), text.search(NEGATED_INVOICE_RE)].filter(
      (i) => i >= 0,
    );
    // Quita las negaciones ("sin factura") antes de buscar "factura".
    const inv = text.replace(new RegExp(NEGATED_INVOICE_RE, "g"), " ").search(INVOICE_RE);

    if (inv >= 0 && cash.length === 0) return true;
    if (inv < 0 && cash.length > 0) return false;
    if (inv >= 0 && cash.length > 0) {
      // Dice las dos cosas: vale la que aparece primero.
      return inv < Math.min(...cash);
    }
  }
  return null;
}

// Las 6 tarifas antiguas, leídas como ciudad + tipo.
function rateCity(r: RateEntry): string | null {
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
const rateType = (r: RateEntry): string | null =>
  r.tourType || (r.product === "night" ? "noct" : null);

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
    const wantsInvoice =
      parseInvoiceFlag(toInvoice) ??
        detectInvoicing(`${tourType ?? ""} ${city ?? ""}`, visit, notes) ??
        false;
    return findRateByCityAndType(
      list,
      tourType,
      city,
      wantsInvoice,
      `${visit ?? ""} ${notes ?? ""}`,
    );
  }

  // Meses anteriores a TYPE_RATES_FROM: comportamiento de siempre, sin
  // observaciones, para no mover importes ya cerrados.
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

/** Tarifas de un operador (para el selector manual del admin). */
export const getOperatorRates = (operatorId: string | null): RateEntry[] =>
  operatorId ? (RATES_BY_OPERATOR.get(operatorId) ?? []) : [];

/** Clave natural de una tarifa (los id de operator_rates cambian al guardar tarifas). */
export const rateToOverride = (r: RateEntry): RateOverride => ({
  product: r.product,
  city: r.city ?? null,
  tourType: r.tourType ?? null,
  invoiced: r.invoiced,
});

function findOverride(operatorId: string, o: RateOverride): RateEntry | null {
  return (
    RATES_BY_OPERATOR.get(operatorId)?.find(
      (r) =>
        r.product === o.product &&
        canonCity(r.city) === canonCity(o.city) &&
        (r.tourType ?? "") === (o.tourType ?? "") &&
        r.invoiced === o.invoiced,
    ) ?? null
  );
}

function wantsInvoiceFor(tour: BillingTour): boolean {
  return (
    parseInvoiceFlag(tour.toInvoice) ??
      detectInvoicing(
        `${tour.tourType ?? ""} ${tour.city ?? ""}`,
        tour.visit,
        tour.notes,
      ) ??
      false
  );
}

// Tarifa de UNA sola ciudad (product gante/brujas/city, sin tipo). No adivina:
// si tras filtrar por factura/efectivo sigue habiendo más de una, devuelve null.
function findScopedRate(
  operatorId: string,
  cityKey: string,
  wantsInvoice: boolean,
): RateEntry | null {
  const hits = (RATES_BY_OPERATOR.get(operatorId) ?? []).filter(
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

export interface GuideFinance {
  fin: TourFinance;
  source: RateSource;
  /** 'all' o clave de ciudad efectiva. */
  scope: string;
  /** El alcance guardado ya no coincide con las ciudades del tour. */
  scopeStale: boolean;
  /** La tarifa manual guardada ya no existe en el Directorio. */
  overrideMissing: boolean;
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

// ─── MES COMPLETO: UN COBRO POR GUÍA, DÍA Y FRANJA ────────────────────────────

const PERIOD_ORDER = { AM: 0, PM: 1, NT: 2, FULLDAY: 3 } as const;

interface Entry {
  tour: BillingTour;
  fin: TourFinance;
}

interface Assigned {
  id: string;
  role: GuideRole;
  /** 0 = lead, 1 = back-up 1, 2 = back-up 2... (menor = más prioridad). */
  rank: number;
}

// Guías que cobran en un tour: el lead y cada back-up (sin repetir), con su
// posición. Los back-ups ya vienen en orden (backup_1, backup_2, backup_3).
function paidGuides(tour: BillingTour): Assigned[] {
  const out: Assigned[] = [];
  const seen = new Set<string>();

  if (tour.leadId) {
    out.push({ id: tour.leadId, role: "lead", rank: 0 });
    seen.add(tour.leadId);
  }
  if (BILL_BACKUPS) {
    let rank = 1;
    for (const backup of tour.backups) {
      if (seen.has(backup.id)) continue;
      seen.add(backup.id);
      out.push({ id: backup.id, role: "backup", rank: rank++ });
    }
  }
  return out;
}

// Menor = antes. Solo desempata tours de la misma fecha y franja.
function slotRank({ tour, fin }: Entry): number {
  return (
    (fin.rated ? 0 : 4) + // un tour sin tarifa no debe quitarle el cobro a otro
    (tour.completed ? 0 : 2) + // finalizado antes que solo confirmado
    (fin.invoiced ? 1 : 0) // efectivo antes que factura
  );
}

function compareEntries(a: Entry, b: Entry): number {
  if (a.tour.date !== b.tour.date) return a.tour.date < b.tour.date ? -1 : 1;

  const period = PERIOD_ORDER[a.tour.period] - PERIOD_ORDER[b.tour.period];
  if (period !== 0) return period;

  if (SLOT_PREFERENCE) {
    const rank = slotRank(a) - slotRank(b);
    if (rank !== 0) return rank;
  }

  return (a.tour.serviceId ?? a.tour.id).localeCompare(
    b.tour.serviceId ?? b.tour.id,
    "es",
    { numeric: true },
  );
}

interface Candidate {
  tourId: string;
  roleRank: number;
  /** Posición del tour en la lista ordenada (desempate a igual rol). */
  order: number;
}

// Calcula todo el mes de una vez, porque saber si a un guía le toca cobrar en
// un tour depende de los demás tours de su día. Un guía asignado a varios tours
// el mismo día y en la misma franja cobra UNA sola vez, tanto en efectivo como
// en factura, en el tour que gane así:
//   1. `overrides`: si el guía eligió a mano uno de esos tours, ese.
//   2. Mejor rol (lead > back-up 1 > back-up 2 > ...).
//   3. A igual rol, el primero según compareEntries.
// En los demás aparece como "ya contado" y no suma.
//
// Los importes de cada guía salen de getGuideFinance (alcance / tarifa manual);
// los del tour son la suma de los guías que cuentan en él.
export function buildMonthBilling(
  tours: BillingTour[],
  overrides: SlotOverrides = {},
): MonthBilling {
  const entries: Entry[] = tours.map((tour) => ({
    tour,
    fin: getTourFinance(tour),
  }));
  entries.sort(compareEntries);

  const byId = new Map(entries.map((e) => [e.tour.id, e.tour]));

  // 1) Candidatos por guía, día y franja.
  const assignedByTour = new Map<string, Assigned[]>();
  const candidates = new Map<string, Candidate[]>();

  entries.forEach(({ tour }, order) => {
    const assigned = paidGuides(tour);
    assignedByTour.set(tour.id, assigned);

    for (const g of assigned) {
      const slot = slotKeyOf(g.id, tour.date, tour.period);
      const list = candidates.get(slot);
      const candidate = { tourId: tour.id, roleRank: g.rank, order };
      if (list) list.push(candidate);
      else candidates.set(slot, [candidate]);
    }
  });

  // 2) Ganador de cada franja.
  const winners = new Map<string, { tourId: string; manual: boolean }>();

  for (const [slot, list] of candidates) {
    const auto = list.reduce((best, c) =>
      c.roleRank < best.roleRank ||
        (c.roleRank === best.roleRank && c.order < best.order)
        ? c
        : best
    );

    const forced = overrides[slot];
    const valid = forced !== undefined && list.some((c) => c.tourId === forced);

    winners.set(slot, {
      tourId: valid ? forced : auto.tourId,
      // Si la elección coincide con la automática no cuenta como manual.
      manual: valid && forced !== auto.tourId,
    });
  }

  // 3) Líneas y totales por tour.
  const bills = new Map<string, TourBilling>();
  const lines: GuideLine[] = [];

  for (const { tour, fin } of entries) {
    const assigned = assignedByTour.get(tour.id) ?? [];
    const countedFins: TourFinance[] = [];

    for (const g of assigned) {
      const slot = slotKeyOf(g.id, tour.date, tour.period);
      const winner = winners.get(slot)!;
      const isCounted = winner.tourId === tour.id;

      const gf = getGuideFinance(tour, g.id);
      if (isCounted) countedFins.push(gf.fin);

      const winnerTour = byId.get(winner.tourId);
      lines.push({
        tourId: tour.id,
        guideId: g.id,
        role: g.role,
        roleRank: g.rank,
        fin: gf.fin,
        counted: isCounted,
        countedIn: isCounted
          ? null
          : (winnerTour?.serviceId ?? winnerTour?.id ?? null),
        slot,
        manual: winner.manual,
        scope: gf.scope,
        source: gf.source,
        scopeStale: gf.scopeStale,
        overrideMissing: gf.overrideMissing,
      });
    }

    const counted = countedFins.length;
    // Un tour hecho sin nadie asignado se cuenta una vez, como antes.
    const used = assigned.length === 0 ? [fin] : countedFins;

    const commissions = used
      .map((f) => f.commission)
      .filter((c): c is number => c !== null);

    bills.set(tour.id, {
      perGuide: fin,
      guides: assigned.length === 0 ? 1 : counted,
      skipped: assigned.length - counted,
      total: used.reduce((s, f) => s + f.total, 0),
      guide: used.reduce((s, f) => s + f.guide, 0),
      commission: commissions.length
        ? commissions.reduce((s, c) => s + c, 0)
        : null,
      invoiced: used.length ? used.every((f) => f.invoiced) : fin.invoiced,
      rated: used.length ? used.every((f) => f.rated) : fin.rated,
    });
  }

  const sorted = entries.map((e) => e.tour);
  return {
    tours: sorted,
    tourById: new Map(sorted.map((t) => [t.id, t])),
    bills,
    lines,
  };
}