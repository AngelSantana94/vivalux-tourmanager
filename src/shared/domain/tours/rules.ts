import type { CalendarEvent } from "./types";

// Reglas de negocio puras sobre tours (sin Supabase).

// Desde esta fecha el sheet tiene las columnas oficiales (ciudad limpia).
// Ajusta el año al octubre correcto.
export const OFFICIAL_CITIES_FROM = "2026-10-01";

// Variantes que deben mostrarse siempre con el mismo nombre.
const CITY_ALIASES: Record<string, string> = {
  brujas: "Brugge",
  brugge: "Brugge",
  bruges: "Brugge",
  Brujas: "Brugge",
  Bruges: "Brugge",
};

export function normalizeCity(city: string | null | undefined): string | null {
  const raw = city?.trim();
  if (!raw) return null;
  const key = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return CITY_ALIASES[key] ?? raw;
}

// ─── VISOLUME: IDIOMA FIJO ─────────────────────────────────────────────────────
// Los tours de Visolume son siempre en español y de momento no se puede cambiar.
// La BD lo fuerza con un trigger (ver visolume_idioma.sql); esto es lo mismo en
// pantalla (mostrarlo por defecto y bloquear el selector).
// Mismas grafías que la edge function ("visolume" / "visolumen").
export const VISOLUME_LANGUAGE = "Español";

export function isVisolumeProvider(name: string | null | undefined): boolean {
  if (!name) return false;
  const k = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  return k === "visolume" || k === "visolumen";
}

// ─── TOUR SIN GUÍA ────────────────────────────────────────────────────────────
// Regla ÚNICA que usan el tablero (triángulo), la hoja del mes (chip "Sin guía")
// y, en la base de datos, el aviso de las 72 h (tours_needing_no_guide_alert):
//   · ningún guía en los 4 puestos (lead y back-ups),
//   · el tour no está Cancelado ni Finalizado (un estado vacío cuenta como activo),
//   · la fecha es de hoy en adelante.
// Ojo: "Confirmado" NO significa que haya guía; por eso no se mira el estado
// salvo para excluir cancelados y finalizados. Los guías salen de meta (los
// mismos objetos que pinta la ficha del tour), así que se actualiza al asignar.
export function isTourWithoutGuide(e: CalendarEvent): boolean {
  const m = e.meta ?? {};
  const status = String(m.status ?? "Confirmado").trim();
  if (status === "Cancelado" || status === "Finalizado") return false;

  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD, hora local
  if (e.date.slice(0, 10) < today) return false;

  return !(m.guideLead || m.backup1 || m.backup2 || m.backup3);
}
