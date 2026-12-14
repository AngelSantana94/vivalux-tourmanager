// ─── TIPOS DEL DIRECTORIO ─────────────────────────────────────────────────────
export type DirectoryKind = "provider" | "operator" | "leader";

export interface DirectoryItem {
  id: string;
  name: string;
  /** Tours que usan este operador / guía correo. */
  tours: number;
  /** Solo en guías correo. */
  phone?: string | null;
}

export interface DirectoryProvider {
  id: string;
  name: string;
  operators: DirectoryItem[];
  leaders: DirectoryItem[];
}

export interface NotDuplicatePair {
  kind: DirectoryKind;
  a: string;
  b: string;
}

export interface DirectoryData {
  providers: DirectoryProvider[];
  /** Operadores / guías correo que no encajan en ningún proveedor. */
  unassigned: { operators: DirectoryItem[]; leaders: DirectoryItem[] };
  /** Pares marcados como "no son el mismo": no se vuelven a avisar. */
  notDuplicates: NotDuplicatePair[];
}

export interface ItemUsage {
  tours: number;
  leaders: number;
}

// ─── REGLAS DE ARCHIVOS POR OPERADOR ──────────────────────────────────────────
// Un operador con las dos reglas en false no exige archivos (es el "skip"):
// no hay ningún campo aparte que guardar.
export interface OperatorAttachmentRule {
  id: string;
  /** Foto Voucher obligatoria para cerrar los tours de este operador. */
  requires_voucher: boolean;
  /** Foto Grupal obligatoria para cerrar los tours de este operador. */
  requires_pax_photo: boolean;
}

export interface ProviderAttachmentRules {
  /** Si el proveedor no exige archivos, las reglas de sus operadores no cuentan. */
  skipsAttachments: boolean;
  rules: OperatorAttachmentRule[];
}

// ─── TARIFAS POR OPERADOR ─────────────────────────────────────────────────────
// "city" = producto nuevo: ciudad (+ tipo opcional). Los otros seis son los de
// siempre y se siguen leyendo igual.
export const RATE_PRODUCTS = [
  "any",
  "brujas",
  "gante",
  "two_cities",
  "night",
  "radio",
  "city",
] as const;

export type RateProduct = (typeof RATE_PRODUCTS)[number];

export interface OperatorRate {
  product: RateProduct;
  /** false = efectivo · true = factura */
  invoiced: boolean;
  /** Lo que se cobra (efectivo) o se factura. En radio: precio por radio. */
  price: number;
  /** Lo que recibe el guía. En factura y radio = price. */
  guide_pay: number;
  /** Solo en product "city". */
  city?: string | null;
  /** Solo en product "city". Puede incluir la duración: "8h", "10h". */
  tour_type?: string | null;
}

export interface OperatorRatesChange {
  operator_id: string;
  /** Lista completa del operador (reemplaza la anterior). Vacía = sin tarifa. */
  rates: OperatorRate[];
}
