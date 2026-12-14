import type { PdfTour } from "../../services/pdfTours.types";
import { TEXT_FIELDS } from "./constants";
import type { Item } from "./types";

export const isEdited = (it: Item) =>
  TEXT_FIELDS.some((f) => (it.cur[f] ?? null) !== (it.orig[f] ?? null));

// Texto en una sola línea y recortado (para mostrar "antes → después").
export const short = (v: unknown, max = 70) => {
  const s = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max)}…` : s || "(vacío)";
};

// Día vacío, por si la IA se dejó uno y hay que añadirlo a mano.
export function blankTour(): PdfTour {
  return {
    service_id: null,
    date: null,
    city: null,
    tour_type: "Privado",
    pax: null,
    period: "NT",
    meeting_point: null,
    visita_o_tour: null,
    almuerzo: null,
    cena: null,
    transporte: null,
    contacto_transporte: null,
    notes: null,
    guide: null,
    phone: null,
  };
}
