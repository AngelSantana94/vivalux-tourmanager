import type {
  PdfPeriod,
  PdfSheetKey,
  PdfTour,
} from "../../services/pdfTours.types";

export const DEFAULT_OPERATOR = "MOSA";
export const DEFAULT_LANGUAGE = "Español";
export const MAX_FILE_MB = 10;
export const ACCEPTED_MIME = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
];

export const LANGUAGES = [
  "Español",
  "Inglés",
  "Francés",
  "Portugués",
  "Italiano",
  "Alemán",
  "Neerlandés",
];

export const SHEET_OPTIONS: { value: PdfSheetKey; label: string }[] = [
  { value: "bruselas", label: "Agenda Bruselas" },
  { value: "brujas", label: "Agenda Brujas" },
];

export const PERIODS: { value: PdfPeriod; label: string; hint: string }[] = [
  { value: "AM", label: "AM", hint: "Mañana" },
  { value: "PM", label: "PM", hint: "Tarde" },
  { value: "NT", label: "NT", hint: "Sin hora" },
  { value: "FULLDAY", label: "FULLDAY", hint: "Día completo" },
];

export const ACTION_BADGE = {
  insert: ["badge-success", "Nuevo"],
  update: ["badge-warning", "Actualiza"],
  fill: ["badge-info", "Completa datos"],
  unchanged: ["badge-ghost", "Ya existe"],
} as const;

// Campos de un día que se pueden editar a mano (para marcar "Editado").
export const TEXT_FIELDS: (keyof PdfTour)[] = [
  "service_id",
  "date",
  "city",
  "tour_type",
  "pax",
  "period",
  "meeting_point",
  "visita_o_tour",
  "almuerzo",
  "cena",
  "transporte",
  "contacto_transporte",
  "notes",
  "guide",
  "phone",
];

// Márgenes laterales mínimos en móvil.
export const PX = "px-1.5 sm:px-5";
