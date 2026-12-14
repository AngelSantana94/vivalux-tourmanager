import type { CalendarView } from "./CalendarView";
import { pad } from "./boardDates";

// Navegación y título de la cabecera del calendario. Todo en "YYYY-MM-DD".

export function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Mueve la fecha N meses conservando el día (si el mes destino es más corto,
// se ajusta al último día: 31 ene + 1 mes → 28 feb).
export function shiftMonth(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const lastDay = new Date(y, m - 1 + months + 1, 0).getDate();
  const date = new Date(y, m - 1 + months, Math.min(d, lastDay));
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatHeaderLabel(dateStr: string, view: CalendarView): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);

  if (view === "month") {
    const label = date.toLocaleDateString("es-ES", {
      month: "long",
      year: "numeric",
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  if (view === "day") {
    return date.toLocaleDateString("es-ES", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  const dow = date.getDay();
  const monday = new Date(date);
  monday.setDate(date.getDate() - ((dow + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  if (monday.getMonth() === sunday.getMonth()) {
    return `${monday.getDate()} – ${sunday.getDate()} ${monday.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}`;
  }
  return `${monday.getDate()} ${monday.toLocaleDateString("es-ES", { month: "short" })} – ${sunday.getDate()} ${sunday.toLocaleDateString("es-ES", { month: "short", year: "numeric" })}`;
}
