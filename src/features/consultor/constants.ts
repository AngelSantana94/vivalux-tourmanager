import type { GuideSlot } from "../../shared/domain/tours";
import type { GuideState } from "./types";

// Ventana de días a incluir en el contexto.
export const PAST_DAYS = 3;
export const FUTURE_DAYS = 45;
export const MAX_CARDS = 30;
export const MAX_GUIDE_CARDS = 12;

// Consultas bajo demanda (<lookup>): límites para controlar coste y tamaño.
export const MAX_LOOKUPS = 2;
export const MAX_LOOKUP_MONTHS = 12;
export const MAX_DETAIL_ROWS = 80;
export const MAX_RADIO_ROWS = 150;

// Solo se mandan al modelo los últimos mensajes para no inflar el coste.
export const MODEL_HISTORY_LIMIT = 24;

// Cachés cortas: tarifas y facturación por mes (se pueden editar en
// Directorio → Operadores → Tarifas, así que no se guardan para siempre).
export const RATES_TTL_MS = 60_000;
export const BILLING_TTL_MS = 60_000;

// ─── PUESTOS DE GUÍA ──────────────────────────────────────────────────────────
export const SLOTS: {
  key: GuideSlot;
  label: string;
  metaKey: "guideLead" | "backup1" | "backup2" | "backup3";
}[] = [
  { key: "guide_lead_id", label: "Titular", metaKey: "guideLead" },
  { key: "backup_1_id", label: "Back-up 1", metaKey: "backup1" },
  { key: "backup_2_id", label: "Back-up 2", metaKey: "backup2" },
  { key: "backup_3_id", label: "Back-up 3", metaKey: "backup3" },
];

export const GUIDE_STATE_LABEL: Record<GuideState, string> = {
  free: "disponible",
  busy: "ya asignado en esa franja",
  blocked: "bloqueado",
  unmarked: "sin disponibilidad marcada",
  inTour: "ya está en este tour",
};

// Estado de la asignación de un guía en un tour: [clase del badge, texto].
export const ASSIGNMENT_LABEL: Record<string, [string, string]> = {
  pending: ["badge-warning", "Pendiente"],
  accepted: ["badge-success", "Confirmado"],
  rejected: ["badge-error", "Rechazó"],
  cancelled: ["badge-ghost", "Cancelado"],
};

// ─── MINI CALENDARIO ──────────────────────────────────────────────────────────
export const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
export const DIAS = ["LU", "MA", "MI", "JU", "VI", "SÁ", "DO"];

// ─── SUGERENCIAS RÁPIDAS ──────────────────────────────────────────────────────
export const QUICK_SUGGESTIONS = [
  "📅 Tours de hoy",
  "📅 Tours de mañana",
  "🧑‍🤝‍🧑 ¿Qué guías están disponibles hoy?",
  "💶 Facturación del mes",
  "⏳ Tours sin confirmar",
  "🎫 Tickets abiertos",
  "📻 Radios alquiladas este mes",
];
