// Fechas "YYYY-MM-DD" en hora local, comunes a las tres vistas del tablero
// (día, semana y mes).

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
