import type { PdfTour } from "../../services/pdfTours.types";

export type Step =
  | "pick"
  | "ready"
  | "reading"
  | "checking"
  | "preview"
  | "saving"
  | "done"
  | "error";

// Cada día: `cur` es lo que se envía a la edge (con las ediciones de la
// coordinadora) y `orig` lo que leyó la IA, para marcar "Editado" y restaurar.
export type Item = { cur: PdfTour; orig: PdfTour };

// Archivo elegido, ya leído en base64 (y su vista previa si es una imagen).
export type PickedFile = {
  name: string;
  mime: string;
  size: number;
  base64: string;
  imageUrl: string | null;
};
