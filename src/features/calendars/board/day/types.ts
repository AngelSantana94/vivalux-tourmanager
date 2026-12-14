import type {
  GuideRef,
  SlotAssignment,
  TourPeriod,
} from "../../../../shared/domain/tours";

export type Period = TourPeriod;

export type RespondState = "accepted" | "rejected";

// Guía de la tarjeta, con su asignación (confirmada / pendiente).
export interface GuideEntry {
  key: string;
  guide: GuideRef;
  assignment?: SlotAssignment;
  /** null = lead; 1..3 = back-up n */
  backup: number | null;
}

// Aviso tipo toast del tablero.
export interface ToastData {
  id: number;
  kind: "success" | "reject" | "error";
  text: string;
}
