import type {
  DocumentRow,
  DocumentSheetResult,
} from "../../services/documentTours.types";

export type Step =
  "pick" | "loading" | "preview" | "confirming" | "done" | "error";

// Cada fila: `cur` es lo que se envía a la edge (con las ediciones de la
// coordinadora) y `orig` lo que leyó del Excel, para marcar "Editado" y restaurar.
export type Item = { cur: DocumentRow; orig: DocumentRow };

// Una pestaña del Excel: sus filas editables y el último resultado de la edge.
export type SheetState = { items: Item[]; result: DocumentSheetResult };
