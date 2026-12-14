export const MONTHS_SHORT = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

export const MONTHS_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// Paleta para operadores (y "Otros" al final en gris).
const SERIES_COLORS = [
  "#ff6b35", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899",
];
const OTHERS_COLOR = "#cbd5e1";

export const colorForSeries = (index: number, key: string) =>
  key === "__others"
    ? OTHERS_COLOR
    : SERIES_COLORS[index % SERIES_COLORS.length];
