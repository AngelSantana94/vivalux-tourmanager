import type { Dispatch, SetStateAction } from "react";
import type {
  CalendarEvent,
  GuideRef,
  GuideSlot,
} from "../../../../shared/domain/tours";
import type { PickerGuide } from "../guidePicker";
import type { TourFormState } from "../types";

// GuideRef + datos de perfil que usa el selector de guías (ciudad e idiomas).
export type GuideFull = GuideRef & PickerGuide;

export interface NamedRef {
  id: string;
  name: string;
}

export type TourMetaOf = NonNullable<CalendarEvent["meta"]>;

export type SetForm = Dispatch<SetStateAction<TourFormState>>;

export type AssignGuideFn = (
  tourId: string,
  guideId: string,
  slot: GuideSlot,
) => Promise<void>;
export type UnassignGuideFn = (tourId: string, slot: GuideSlot) => Promise<void>;

// Campos que solo tiene la Agenda de Bruselas (columnas del Sheet).
export type BruselasKey =
  | "visita_o_tour"
  | "almuerzo"
  | "cena"
  | "transporte"
  | "contacto_transporte";

export interface SlotDef {
  slot: GuideSlot;
  labelKey: "lead" | "backup1" | "backup2" | "backup3";
}
