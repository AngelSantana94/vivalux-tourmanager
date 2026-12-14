// Formateadores de importes, meses y fechas para las pantallas (Facturación,
// Mila...). Todos aceptan el idioma: por defecto, español.

// Los importes enteros salen sin decimales ("12.345 €"); si hay céntimos
// (p. ej. 1,65 €) se muestran los dos decimales.
export function formatEuro(n: number, locale = "es-ES"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatEuroOrDash(n: number | null, locale = "es-ES"): string {
  return n === null ? "—" : formatEuro(n, locale);
}

// "2026-10" → "octubre de 2026"
export function formatMonth(m: string, locale = "es-ES"): string {
  const [y, mon] = m.split("-");
  return new Date(parseInt(y), parseInt(mon) - 1, 1).toLocaleDateString(
    locale,
    { month: "long", year: "numeric" },
  );
}

// Últimos 12 meses, el más reciente primero: ["2026-10", "2026-09", ...]
export function generateMonths(): string[] {
  const months: string[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
    );
  }
  return months;
}

// "2026-09-04" → "4 sept 2026"
export function formatEntryDate(dateStr: string, locale = "es-ES"): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d)
    .toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replace(/\.$/, "")
    .replace(/\. /, " ");
}
