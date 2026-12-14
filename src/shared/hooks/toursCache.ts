import type { CalendarEvent } from "../domain/tours";

const CACHE_KEY = "vlx_tours_v1";

// Caché local de tours para pintar el calendario al instante mientras llega
// la respuesta de Supabase.
export function readCache(): CalendarEvent[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as CalendarEvent[]) : [];
  } catch {
    return [];
  }
}

export function writeCache(events: CalendarEvent[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(events));
  } catch {
    // localStorage lleno o bloqueado: no es crítico, la próxima carga vuelve a pedir a Supabase
  }
}
