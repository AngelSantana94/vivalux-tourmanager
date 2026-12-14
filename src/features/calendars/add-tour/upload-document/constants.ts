import type { DocumentAgenda } from "../../services/documentTours.types";

export const AGENDAS: { key: DocumentAgenda; label: string }[] = [
  { key: "brujas", label: "Brujas" },
  { key: "bruselas", label: "Bruselas" },
];

export const ACTION_BADGE = {
  insert: ["badge-success", "Nuevo"],
  fill: ["badge-info", "Completa datos"],
  unchanged: ["badge-ghost", "Ya existe"],
} as const;

// Márgenes laterales mínimos en móvil.
export const PX = "px-1.5 sm:px-5";
