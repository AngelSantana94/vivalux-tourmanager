import type { GuideSlot } from "../../../../shared/domain/tours";
import type { Option, SlotMetaKey } from "./types";

// ─── ESTADOS ────────────────────────────────────────────────────────────────
export const STATUSES = ["Pendiente", "Confirmado", "Finalizado", "Cancelado"];

// Pastilla del estado (sólida, destaca sobre el color de la fila).
export const STATUS_STYLE: Record<string, string> = {
  Pendiente: "bg-amber-400 text-amber-950",
  Confirmado: "bg-emerald-600 text-white",
  Finalizado: "bg-sky-600 text-white",
  Cancelado: "bg-rose-600 text-white",
};

// Color de TODA la fila según el estado. Opaco (la columna fija no debe dejar
// ver lo que pasa por debajo) y con texto oscuro fijo para que se lea igual en
// cualquier tema.
export const ROW_STYLE: Record<string, string> = {
  Pendiente: "bg-amber-100 group-hover:bg-amber-200",
  Confirmado: "bg-emerald-100 group-hover:bg-emerald-200",
  Finalizado: "bg-sky-100 group-hover:bg-sky-200",
  Cancelado: "bg-rose-100 group-hover:bg-rose-200",
};
export const ROW_DEFAULT = "bg-zinc-100 group-hover:bg-zinc-200";

export const STATUS_DOT: Record<string, string> = {
  Pendiente: "bg-amber-400",
  Confirmado: "bg-emerald-500",
  Finalizado: "bg-sky-500",
  Cancelado: "bg-rose-500",
};

export const STATUS_OPTS: Option[] = STATUSES.map((v) => ({
  value: v,
  label: v,
}));

// ─── FRANJAS ────────────────────────────────────────────────────────────────
// EXTRA1 y EXTRA2 son colores de reserva: el día que exista una franja nueva
// (p. ej. "EV"), cambia la clave EXTRA1 por su nombre, ponla en PERIOD_ORDER y
// en PERIOD_OPTS, y añádela a TOUR_PERIODS en shared/domain/tours/period.ts.
export const PERIOD_STYLE: Record<string, string> = {
  FULLDAY: "bg-orange-500 text-white",
  AM: "bg-sky-500 text-white",
  PM: "bg-violet-500 text-white",
  NT: "bg-zinc-500 text-white",
  EXTRA1: "bg-teal-600 text-white",
  EXTRA2: "bg-pink-500 text-white",
};
export const PERIOD_FALLBACK = "bg-zinc-400 text-white";
export const PERIOD_ORDER: Record<string, number> = {
  FULLDAY: 0,
  AM: 1,
  PM: 2,
  NT: 3,
  EXTRA1: 4,
  EXTRA2: 5,
};
export const PERIOD_SHORT: Record<string, string> = { FULLDAY: "FULL" };
export const PERIOD_OPTS: Option[] = [
  { value: "FULLDAY", label: "Fullday" },
  { value: "AM", label: "AM" },
  { value: "PM", label: "PM" },
  { value: "NT", label: "NT" },
];

// ─── PUESTOS DE GUÍA ────────────────────────────────────────────────────────
export const SLOTS: GuideSlot[] = [
  "guide_lead_id",
  "backup_1_id",
  "backup_2_id",
  "backup_3_id",
];
// Dónde deja `adaptTours` el guía de cada puesto dentro de `meta`.
export const SLOT_META: Record<GuideSlot, SlotMetaKey> = {
  guide_lead_id: "guideLead",
  backup_1_id: "backup1",
  backup_2_id: "backup2",
  backup_3_id: "backup3",
};
export const SLOT_LABEL: Record<GuideSlot, string> = {
  guide_lead_id: "Guía Lead",
  backup_1_id: "Back-up 1",
  backup_2_id: "Back-up 2",
  backup_3_id: "Back-up 3",
};

// ─── MEDIDAS Y AJUSTES ──────────────────────────────────────────────────────
export const SELECT_W = 38; // ancho de la columna de casillas (solo admin)
export const HEADER_H = 36; // alto de la cabecera fija
export const HIDDEN_LS_KEY = "monthsheet.hiddenColumns.v1";

// Botón de las barras de la hoja (Duplicar, Editar, Borrar, Columnas).
export const ACT_BTN =
  "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-40 disabled:cursor-not-allowed";
