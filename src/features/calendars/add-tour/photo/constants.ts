import type { PhotoField, PhotoTour } from "../../services/tourPhoto.types";

export const TOUR_FIELDS: (keyof PhotoTour)[] = [
  "tour_type",
  "service_id",
  "guide",
  "phone",
  "date",
];

export const FIELD_LABELS: Record<PhotoField, string> = {
  tour_type: "Tipo de tour",
  service_id: "ID",
  guide: "Tour leader",
  phone: "Teléfono",
  date: "Fecha",
};

export const ACTION_BADGE = {
  insert: ["badge-success", "Nuevo"],
  fill: ["badge-info", "Completa datos"],
  unchanged: ["badge-ghost", "Ya existe"],
} as const;

// Márgenes laterales mínimos en móvil.
export const PX = "px-1.5 sm:px-5";
