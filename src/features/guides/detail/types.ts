export type { Guide, GuidePatch, ProfileRole } from "../types";

// Cajas naranjas editables del perfil.
export type BoxField = "fixed_days" | "notes";

export interface CalendarCursor {
  year: number;
  month: number;
}
