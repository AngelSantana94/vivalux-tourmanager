import type { PhotoTour } from "../../services/tourPhoto.types";

export type Step =
  | "pick"
  | "ready"
  | "reading"
  | "checking"
  | "preview"
  | "saving"
  | "done"
  | "error";

// Cada tour leído: `cur` es lo que se envía a la edge (con las ediciones de la
// admin) y `orig` lo que leyó la IA, para poder marcar "Editado" y restaurar.
export type Item = { cur: PhotoTour; orig: PhotoTour };
