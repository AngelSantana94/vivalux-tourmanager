// ─── TIPOS DE import-tour-pdf (espejo de lo que devuelve la edge) ────────────
export type PdfPeriod = "AM" | "PM" | "NT" | "FULLDAY";
export type PdfSheetKey = "bruselas" | "brujas";

// Todo lo que se puede editar a mano de un día.
export type PdfTour = {
  service_id: string | null;
  date: string | null;
  city: string | null;
  tour_type: string | null;
  pax: number | null;
  period: PdfPeriod;
  meeting_point: string | null;
  visita_o_tour: string | null;
  almuerzo: string | null;
  cena: string | null;
  transporte: string | null;
  contacto_transporte: string | null;
  notes: string | null;
  guide: string | null;
  phone: string | null;
};

export type PdfSettings = {
  operator: string;
  sheet: PdfSheetKey;
  language: string;
};

export type PdfChange = {
  field: string;
  label: string;
  kind: "fill" | "update";
  from: unknown;
  to: unknown;
};

export type PdfPreviewRow = {
  index: number;
  service_id: string;
  generated: boolean;
  date: string;
  city: string | null;
  tour_type: string | null;
  pax: number | null;
  period: PdfPeriod;
  meeting_point: string | null;
  visita_o_tour: string | null;
  almuerzo: string | null;
  cena: string | null;
  transporte: string | null;
  notes: string | null;
  leaderName: string | null;
  phone: string | null;
  action: "insert" | "update" | "fill" | "unchanged";
  changes: PdfChange[];
  note: string | null;
  warnings: string[];
};

export type PdfRejectedRow = {
  index: number;
  service_id: string | null;
  date: string | null;
  city: string | null;
  reason: string;
};

export type PdfPreview = {
  rows: PdfPreviewRow[];
  rejected: PdfRejectedRow[];
  newLeaders: string[];
  newOperator: boolean;
  summary: {
    toInsert: number;
    toUpdate: number;
    toFill: number;
    unchanged: number;
    rejected: number;
    generatedIds: number;
  };
};

export type PdfReadResult = {
  file_code: string | null;
  total_pax: number | null;
  tours: PdfTour[];
};

export type PdfConfirmResult = {
  success: boolean;
  inserted: number;
  updated: number;
  filled: number;
  unchanged: number;
  rejected: PdfRejectedRow[];
  errors: string[];
  sheet: {
    ok: boolean;
    created: number;
    existed: number;
    skipped: boolean;
    error: string | null;
    failed: { serviceId: string; reason: string }[];
  };
};
