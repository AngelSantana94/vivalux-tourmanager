// Utilidades de fecha compartidas. Antes estaban copiadas en ~12 archivos
// (pad, getTodayStr, toISODate...) y en Availability.utils.ts.
// Todas trabajan en hora LOCAL y con fechas "YYYY-MM-DD".

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Date -> "YYYY-MM-DD" en hora local (no usa toISOString, que es UTC). */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Hoy como "YYYY-MM-DD" en hora local. */
export function getTodayStr(): string {
  return toISODate(new Date());
}

/** "YYYY-MM-DD" -> Date a las 00:00 locales. */
export function parseISODate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function buildMonthGrid(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startOffset = (firstDay.getDay() + 6) % 7; // lunes = 0

  const cells: (Date | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++)
    cells.push(new Date(year, month, d));
  return cells;
}

// "Octubre 2026" / "October 2026" / "Oktober 2026"
export function getMonthLabel(lang: string, year: number, month: number) {
  const name = new Intl.DateTimeFormat(lang, { month: "long" }).format(
    new Date(year, month, 1),
  );
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

// 2 letras, lunes primero: es → lu ma mi ju vi sá do · en → mo tu we th fr sa su
export function getWeekdayLabels(lang: string): string[] {
  const fmt = new Intl.DateTimeFormat(lang, { weekday: "short" });
  return Array.from({ length: 7 }, (_, i) =>
    fmt
      .format(new Date(2024, 0, 1 + i)) // 1 ene 2024 fue lunes
      .replace(/[^\p{L}]/gu, "")
      .slice(0, 2),
  );
}
