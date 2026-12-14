export type PhotoField =
  "tour_type" | "service_id" | "guide" | "phone" | "date";
export const PHOTO_FIELDS: PhotoField[] = [
  "tour_type",
  "service_id",
  "guide",
  "phone",
  "date",
];

// Lo que sale de la imagen, sin validar (la edge valida y completa).
export interface PhotoTour {
  tour_type: string | null;
  service_id: string | null;
  guide: string | null;
  phone: string | null;
  date: string | null; // YYYY-MM-DD
}

export interface PhotoUnknownColumn {
  position: number;
  description: string;
  sample_values: string[];
}

export interface PhotoReadResult {
  tours: PhotoTour[];
  cancelledCount: number;
  unknownColumns: PhotoUnknownColumn[];
  missingColumns: PhotoField[];
  columnOrder: string[];
}

export interface PhotoPreviewRow {
  index: number;
  tour_type: string | null;
  service_id: string;
  generated: boolean;
  leaderName: string | null;
  phone: string | null;
  date: string;
  operatorName: string | null;
  operatorSource: "id" | "type" | null;
  providerName: string;
  action: "insert" | "fill" | "unchanged";
  note: string | null;
  warnings: string[];
}

export interface PhotoRejectedRow {
  index: number;
  tour_type: string | null;
  service_id: string | null;
  guide: string | null;
  phone: string | null;
  date: string | null;
  reason: string;
}

export interface PhotoNewLeader {
  name: string;
  phone: string | null;
  rows: number[]; // posiciones en la lista enviada
  similar: string[]; // nombres existentes parecidos
}

export interface PhotoNewType {
  name: string;
  rows: number[];
}

export interface PhotoPreview {
  rows: PhotoPreviewRow[];
  rejected: PhotoRejectedRow[];
  newLeaders: PhotoNewLeader[];
  newTourTypes: PhotoNewType[];
  summary: {
    toInsert: number;
    toFill: number;
    unchanged: number;
    rejected: number;
    generatedIds: number;
    withoutOperator: number;
  };
}

export interface PhotoConfirmResult {
  inserted: number;
  filled: number;
  unchanged: number;
  generatedIds: number;
  rejected: PhotoRejectedRow[];
}
