// "Lunes 30 de noviembre" a partir de "YYYY-MM-DD" (o, con `withYear`,
// "Lunes 30 de noviembre de 2026"). Lo usan las vistas previas de los modales
// de importación (foto, WhatsApp, PDF, documento...). Texto en español fijo.
export function formatDay(iso: string, withYear = false): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const s = d.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" as const } : {}),
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}