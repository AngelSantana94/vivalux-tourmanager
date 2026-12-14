import type { TourPeriod } from "./types";

// Muchos tours son privados y no traen hora exacta en el Sheet, así que el
// calendario se organiza por franja en vez de por horario fijo.

// Opciones del selector de franja, en el orden en que se muestran.
export const TOUR_PERIODS: TourPeriod[] = ["AM", "PM", "NT", "FULLDAY"];

// Texto completo (selectores): "Fullday". El valor guardado es "FULLDAY".
export function periodLabel(p: TourPeriod): string {
  return p === "FULLDAY" ? "Fullday" : p;
}

// Texto corto para sitios estrechos (columna de franjas del tablero): "Full".
export function periodShortLabel(p: TourPeriod): string {
  return p === "FULLDAY" ? "Full" : p;
}

// Normaliza cualquier valor que llegue de la BD (por si queda algún "SC" viejo).
export function normalizePeriod(p: string | null | undefined): TourPeriod {
  return p === "AM" || p === "PM" || p === "FULLDAY" ? p : "NT";
}

// Dos franjas chocan si son la misma, o si una es FULLDAY y la otra AM/PM.
// NT solo choca con NT.
export function periodsOverlap(a: TourPeriod, b: TourPeriod): boolean {
  return (
    a === b ||
    (a === "FULLDAY" && (b === "AM" || b === "PM")) ||
    (b === "FULLDAY" && (a === "AM" || a === "PM"))
  );
}

// Todas las franjas con las que choca `p` (incluida ella misma). Sirve para
// filtrar en consultas: .in("period", overlappingPeriods(p)).
export function overlappingPeriods(p: TourPeriod): TourPeriod[] {
  return TOUR_PERIODS.filter((q) => periodsOverlap(p, q));
}
