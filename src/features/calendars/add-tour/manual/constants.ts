import type { TourPeriod } from "../../../../shared/domain/tours";
import type { SheetChoice } from "../../services/quickCreate.types";

export const GENERATED_ID_PREFIX = "TM-";

export const DEFAULT_CITY = "Brugge";
export const DEFAULT_MEETING_POINT = "Bargeplein"; // provisional, ver nota
export const DEFAULT_LANGUAGE = "Español";

// Cada agenda con su nombre en pantalla y sus valores por defecto. Brujas se
// queda con los de siempre; Bruselas no tiene un punto de encuentro fijo.
export const SHEET_OPTIONS: {
  value: SheetChoice;
  label: string;
  city: string;
  meeting: string;
}[] = [
  {
    value: "brujas",
    label: "Agenda Brujas",
    city: DEFAULT_CITY,
    meeting: DEFAULT_MEETING_POINT,
  },
  {
    value: "bruselas",
    label: "Agenda Bruselas",
    city: "Bruselas",
    meeting: "",
  },
];

export const PERIOD_HINT: Record<TourPeriod, string> = {
  AM: "Mañana",
  PM: "Tarde",
  NT: "Sin hora",
  FULLDAY: "Día completo",
};

// ─── CLUB DE LOS 60 ──────────────────────────────────────────────────────────
// Misma regla que RULES["club60"] en parser.ts (import-tour-whatsapp). Si
// cambias una, cambia la otra.
//  · Genera SIEMPRE dos tours: C60-AAAAMMDD#1 y C60-AAAAMMDD#2.
//  · Tipo "Club de los 60"; operador Panavisión (si no se elige otro).
//  · Sin pax, sin hora y sin expediente. El periodo no se fuerza.
export const CLUB60_RE = /club\s*(de\s*los\s*)?60/;
export const CLUB60_TYPE = "Club de los 60";
export const CLUB60_OPERATOR = "Panavisión";

// ─── SHEET DE CADA PROVEEDOR ─────────────────────────────────────────────────
// Proveedor (por nombre) → edge function que escribe en SU Sheet.
//
// Para añadir un proveedor con Sheet propio: crea su edge function y añade una
// línea aquí. Un proveedor que NO aparece en esta lista (por ejemplo uno nuevo
// creado para un tour express) NO tiene Sheet: el tour se guarda solo en la app.
export const SHEET_SYNC_BY_PROVIDER: { match: RegExp; fn: string }[] = [
  { match: /visolum/, fn: "sync-google-sheets-visolume" },
  { match: /bespoke/, fn: "sync-google-sheets" },
  // { match: /nombre-del-proveedor/, fn: "sync-google-sheets-xxxx" },
];
