// Tipos del dominio de facturación. Aquí viven tanto los de las reglas
// (tarifas, importes) como los de los datos que traen los adapters, para que
// ninguno de los dos lados dependa del otro.

// ─── TARIFAS ──────────────────────────────────────────────────────────────────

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

/** Tarifa fijada a mano para un guía (clave natural: los id cambian al guardar tarifas). */
export interface RateOverride {
  product: string;
  city: string | null;
  tourType: string | null;
  invoiced: boolean;
}

// ─── DATOS DE LOS TOURS ───────────────────────────────────────────────────────

export type BillingPeriod = "AM" | "PM" | "NT" | "FULLDAY";

export interface BillingViewer {
  isAdmin: boolean;
  guideId: string | null;
}

export interface BillingGuideRef {
  id: string;
  /** null si no se pudo resolver (p. ej. la RLS no deja ver a ese guía). */
  name: string | null;
}

export interface BillingGuideOption {
  id: string;
  name: string;
}

/** Ajustes de facturación de un guía en un tour (tabla tour_guide_billing). */
export interface GuideBillingSetting {
  /** 'all' o clave canónica de ciudad ('gante', 'brujas'...). */
  scope: string;
  rateOverride: RateOverride | null;
}

export interface BillingTour {
  id: string;
  date: string; // YYYY-MM-DD
  /** Franja del día. Dos tours de un guía el mismo día y franja se cobran una vez. */
  period: BillingPeriod;
  serviceId: string | null;
  tourType: string | null;
  /** "Brugge" = una ciudad; "Gante + Brujas" = dos. Decide la tarifa. */
  city: string | null;
  /** Observaciones del tour: ahí suele decir si se factura o es en efectivo. */
  notes: string | null;
  /** Texto libre "Visita o Tour" (a veces trae la forma de cobro). */
  visit: string | null;
  /** Columna "Facturar" de la agenda (tours.to_invoice). */
  toInvoice: string | null;
  status: string | null;
  /** Finalizado por el guía (status Finalizado o completed_at). */
  completed: boolean;
  leadId: string | null;
  leadName: string | null;
  /** Back-ups asignados (sin repetir y sin incluir al lead). También cobran. */
  backups: BillingGuideRef[];
  providerId: string | null;
  providerName: string | null;
  operatorName: string | null;
  operatorId: string | null;
  /**
   * Ajustes por guía (alcance de ciudad / tarifa manual) en FULLDAY multiciudad.
   * Clave = id del guía. Vacío o ausente = todo por defecto.
   */
  guideBilling?: Record<string, GuideBillingSetting>;
}

// ─── IMPORTES ─────────────────────────────────────────────────────────────────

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

/** Importes de UN guía concreto en un tour, y de dónde salen. */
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
