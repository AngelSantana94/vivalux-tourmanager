import { MAX_LOOKUP_MONTHS } from "./constants";

// Fechas de Mila. Todas trabajan con "YYYY-MM-DD" en hora local.
// TODO: al migrar shared/utils/date.ts, comprobar qué de esto ya existe allí
// (toISODate, pad…) y reutilizarlo.

export function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

// Hora si es de hoy, "6 dic" si no (lista del historial).
export function relDay(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  return same
    ? d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

// Semana en curso (de hoy al domingo) y la siguiente (lunes a domingo).
export function weekInfo() {
  const now = new Date();
  const dow = (now.getDay() + 6) % 7; // lunes = 0
  const sunday = new Date(now);
  sunday.setDate(now.getDate() + (6 - dow));
  const nextMon = new Date(sunday);
  nextMon.setDate(sunday.getDate() + 1);
  const nextSun = new Date(nextMon);
  nextSun.setDate(nextMon.getDate() + 6);
  return {
    thisWeek: { from: toISODate(now), to: toISODate(sunday) },
    nextWeek: { from: toISODate(nextMon), to: toISODate(nextSun) },
  };
}

// Meses ("YYYY-MM") que toca un rango. Falla si supera el máximo permitido.
export function monthsBetween(from: string, to: string): string[] {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  const out: string[] = [];
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${pad(m)}`);
    if (out.length > MAX_LOOKUP_MONTHS) {
      throw new Error(`El periodo no puede superar ${MAX_LOOKUP_MONTHS} meses.`);
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

// Los 42 días (6 semanas, empezando en lunes) que pinta el mini calendario.
export function getCalendarDays(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // lunes = 0
  const gridStart = new Date(year, month, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
}
