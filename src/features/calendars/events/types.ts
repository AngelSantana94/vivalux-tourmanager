// Tipos compartidos por la ficha del tour.
import type { TourUpdateInput } from "../../../shared/domain/tours";

export interface TourFormState {
  tour_type: string;
  date: string;
  city: string;
  language: string | null;
  pax: number;
  meeting_point: string;
  notes: string;
  provider_id: string | null;
  tour_operator_id: string | null;
  tour_leader_id: string | null;
  tour_leader_phone: string | null;
  // Hora de llegada (todos los tours) y columnas de la Agenda de Bruselas.
  // Texto; "" = vacío (al guardar se convierte en null).
  arrival_time: string;
  visita_o_tour: string;
  almuerzo: string;
  cena: string;
  transporte: string;
  contacto_transporte: string;
}

// Fila de radios mientras se edita.
export type RadioDraft = {
  key: string;
  guideId: string | null;
  guideName: string;
  quantity: number;
};

export type UpdateTourFn = (id: string, data: TourUpdateInput) => Promise<void>;
