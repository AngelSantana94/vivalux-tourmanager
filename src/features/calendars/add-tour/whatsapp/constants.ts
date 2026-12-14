import type { WhatsappRowAction } from "../../services/whatsappTours.types";

export const EDITABLE_FIELDS = [
  "date",
  "tour_type",
  "operator",
  "period",
  "arrival",
  "pax",
  "leader",
  "notes",
] as const;

export const PERIODS = ["AM", "PM", "NT"];

export const ACTION_BADGE: Record<WhatsappRowAction, [string, string]> = {
  insert: ["badge-success", "Nuevo"],
  fill: ["badge-info", "Completar"],
  unchanged: ["badge-ghost", "Sin cambios"],
  conflict: ["badge-error", "Conflicto"],
};

// Nombres legibles de los campos que la edge rellena / compara.
export const FIELD_LABEL: Record<string, string> = {
  pax: "pax",
  arrival_time: "hora",
  notes: "notas",
  tour_operator_id: "operador",
  tour_leader_id: "guía correo",
  period: "periodo",
};
