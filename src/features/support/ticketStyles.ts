import type { TicketStatus } from "./services/support.adapter";

// Colores de la etiqueta de estado. Los usan la lista y el detalle de
// coordinación y "Mis tickets" de la guía.
export const STATUS_STYLE: Record<TicketStatus, string> = {
  open: "bg-amber-100 text-amber-700",
  in_progress: "bg-sky-100 text-sky-700",
  resolved: "bg-emerald-100 text-emerald-700",
  closed: "bg-base-200 text-base-content/60",
};
