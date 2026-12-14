import type { TourPeriod } from "../../../../shared/domain/tours";
import type { SheetChoice } from "../../services/quickCreate.types";

export type FormState = {
  service_id: string;
  tour_type: string;
  date: string;
  pax: number;
  period: TourPeriod;

  tour_leader_id: string | null;
  tour_leader_name: string;
  tour_leader_phone: string;

  provider_id: string | null;
  provider_name: string;

  tour_operator_id: string | null;
  tour_operator_name: string;

  city: string;
  meeting_point: string;

  language: string;

  // Solo Bespoke: a qué agenda va el tour. Visolume y el resto no la usan.
  sheet: SheetChoice;

  // Solo Agenda Bruselas (columnas que Agenda Brujas no tiene).
  visita_o_tour: string;
  almuerzo: string;
  cena: string;
  transporte: string;
  contacto_transporte: string;

  status: string;
};
