// Tipos del import de tours desde WhatsApp (edge import-tour-whatsapp).

export type WhatsappRowAction = "insert" | "fill" | "unchanged" | "conflict";

export interface WhatsappRowDiff {
  field: string;
  db: unknown;
  whatsapp: unknown;
}

export interface WhatsappPreviewRow {
  index: number;
  date: string; // YYYY-MM-DD
  service_id: string;
  generated: boolean;
  tour_type: string;
  operator: string | null;
  leader: string | null;
  pax: number | null;
  period: string | null; // "AM" | "PM" | null
  arrival: string | null; // "HH:MM"
  notes: string | null;
  action: WhatsappRowAction;
  fillFields: string[];
  differs: WhatsappRowDiff[];
  assumptions: string[];
  note?: string;
}

// Cambios de la admin sobre una fila. Solo van los campos que cambió (o el
// guía correo emparejado con la BD, junto con su teléfono).
// La clave del mapa es `WhatsappPreviewRow.index`.
export interface WhatsappRowOverride {
  date?: string; // YYYY-MM-DD
  tour_type?: string;
  operator?: string | null;
  period?: string | null;
  arrival?: string | null; // "HH:MM"
  pax?: number | null;
  leader?: string | null;
  leader_phone?: string | null;
  notes?: string | null;
}
export type WhatsappOverrides = Record<number, WhatsappRowOverride>;

export interface WhatsappPreviewSummary {
  toInsert: number;
  toFill: number;
  unchanged: number;
  conflicts: number;
  generatedIds: number;
  withDifferences: number;
}

export interface WhatsappPreview {
  rows: WhatsappPreviewRow[];
  ignored: string[];
  warnings: string[];
  summary: WhatsappPreviewSummary;
}

// Respuesta de append_tours (filas creadas en el Sheet). Todo opcional: la edge
// puede devolver `skipped`, `error` o el detalle según el caso.
export interface WhatsappSheetResult {
  success?: boolean;
  skipped?: boolean;
  reason?: string;
  error?: string;
  created?: number;
  existed?: number;
  failed?: { serviceId: string; reason: string }[];
}

export interface WhatsappConfirmResult {
  inserted: number;
  filled: number;
  unchanged: number;
  conflicts: WhatsappPreviewRow[];
  warnings: string[];
  sheet: WhatsappSheetResult;
  errors: string[];
}
