import type {
  CalendarEvent,
  GuideRef,
  GuideSlot,
  TourMeta,
} from "../../../../shared/domain/tours";
import { pad } from "../../../../shared/utils/date";
import { SLOT_META } from "./constants";

// ─── LECTURA DEL TOUR ───────────────────────────────────────────────────────
export const metaOf = (e: CalendarEvent): TourMeta => e.meta ?? {};

export const statusOf = (e: CalendarEvent) =>
  String(metaOf(e).status ?? "Confirmado").trim();

export const isBruselas = (e: CalendarEvent) =>
  String(metaOf(e).sheetSource ?? "")
    .trim()
    .toLowerCase() === "bruselas";

// Guía que ocupa un puesto del tour (null si está vacío).
export const slotGuide = (e: CalendarEvent, slot: GuideSlot): GuideRef | null =>
  metaOf(e)[SLOT_META[slot]] ?? null;

// ─── TEXTO ──────────────────────────────────────────────────────────────────
// Cadena vacía → null (para columnas que admiten "sin valor").
export const blank = (v: string) => v.trim() || null;

// Sin tildes y en minúsculas, para buscar.
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

// Texto legible (negro/blanco) sobre el color de un proveedor.
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum =
    (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#1e293b" : "#ffffff";
}

export function errMsg(err: unknown): string {
  const m = err instanceof Error ? err.message : "No se pudo guardar";
  if (/duplicate key/i.test(m) && /service_id/i.test(m)) {
    return "Ya existe un tour con ese ID de servicio.";
  }
  return m;
}

// ─── FECHAS ─────────────────────────────────────────────────────────────────
const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// "Lun 30/11/2026" (o "Hoy 14/11/2026"), parecido a como se ve en el Sheet.
export function fmtDate(dateStr: string, today: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const wd =
    dateStr === today ? "Hoy" : WEEKDAYS[new Date(y, m - 1, d).getDay()];
  return `${wd} ${pad(d)}/${pad(m)}/${y}`;
}

// "noviembre de 2026" a partir de "2026-11".
export function monthTitle(monthKey: string) {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric",
  });
}
