// Fechas de los tickets en el idioma activo de la app (`i18n.language`).

// "6 dic, 21:10" — fecha y hora de creación.
export const formatDateTime = (iso: string, locale: string): string =>
  new Date(iso).toLocaleString(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

// "6 dic" — acepta YYYY-MM-DD o un timestamp completo.
export const formatShortDate = (iso: string, locale: string): string =>
  new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(
    locale,
    { day: "numeric", month: "short" },
  );
