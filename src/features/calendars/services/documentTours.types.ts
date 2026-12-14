// ─── TIPOS DE import-tour-document (espejo de lo que devuelve la edge) ───────
// Una fila leída del Excel, editable. `grupo: null` = "Sin ID" (la edge genera
// el ID a partir de fecha, operador y tour leader).
// `operator` y `source_leader` los pone la edge según el formato del documento;
// la interfaz solo los conserva y los devuelve tal cual.
export interface DocumentRow {
  grupo: string | null;
  date: string; // YYYY-MM-DD
  start_time: string | null; // "HH:MM" o "HH:MM:SS"
  pax: number | null;
  phone: string | null;
  leader: string | null;
  operator?: string | null;
  source_leader?: string | null;
}

export interface DocumentPlanRow {
  index: number; // posición en la lista de filas enviada
  service_id: string;
  generated: boolean;
  date: string;
  start_time: string | null;
  timePeriod: "AM" | "PM" | "NT";
  pax: number | null;
  tour_leader_phone: string | null;
  operatorName: string | null;
  leaderName: string | null;
  providerName: string;
  action: "insert" | "fill" | "unchanged";
  note: string | null;
}

export interface DocumentNewLeader {
  name: string;
  phone: string | null;
  rows: number[];
  similar: string[];
}

export interface DocumentBlockedMonth {
  month: string;
  message: string;
}

export interface DocumentSheetResult {
  error?: string;
  rowCount: number;
  rows: DocumentRow[]; // solo viene en la primera lectura del archivo
  sample: DocumentPlanRow[];
  summary: { toInsert: number; toFill: number; unchanged: number };
  blockedMonths: DocumentBlockedMonth[];
  newLeaders: DocumentNewLeader[];
  skipped: { row: number; reason: string }[];
  missingColumns: string[];
  format?: "eme" | "bespoke"; // solo viene en la primera lectura del archivo
}

// Agenda (Sheet) a la que van los tours nuevos. Por defecto, Brujas.
export type DocumentAgenda = "brujas" | "bruselas";

export interface DocumentPreviewResult {
  sheetNames: string[];
  results: Record<string, DocumentSheetResult>;
}

export interface DocumentConfirmSummary {
  inserted: number;
  filled: number;
  unchanged: number;
  warnings: string[];
  unmatchedOperators: string[];
  sheetError: string | null;
}
