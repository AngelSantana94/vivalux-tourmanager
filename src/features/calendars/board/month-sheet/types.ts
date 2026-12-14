import type { ReactNode } from "react";
import type {
  CalendarEvent,
  GuideRef,
  GuideSlot,
  SlotMetaKey,
  TourMeta,
  TourUpdateInput,
} from "../../../../shared/domain/tours";

// ─── PROPS DE LA HOJA ───────────────────────────────────────────────────────
export interface MonthSheetProps {
  selectedDate: string; // YYYY-MM-DD — el mes visible es el de esta fecha
  events: CalendarEvent[]; // filtrados por ciudad / proveedor / operador
  allEvents: CalendarEvent[]; // sin filtrar: de aquí salen las listas de opciones
  onSelectDate: (date: string) => void;
  onSelectEvent: (id: string) => void;
  onUpdate: (id: string, data: TourUpdateInput) => Promise<void>;
  onAssignGuide: (
    tourId: string,
    guideId: string,
    slot: GuideSlot,
  ) => Promise<void>;
  onUnassignGuide: (tourId: string, slot: GuideSlot) => Promise<void>;
  /**
   * Se llama tras duplicar o borrar (que van directo a la BD) para que el padre
   * recargue los tours. Si tu hook ya escucha cambios en tiempo real, no hace
   * falta pasarlo.
   */
  onChanged?: () => void | Promise<void>;
}

// ─── META DEL TOUR ──────────────────────────────────────────────────────────
// `TourMeta` y `SlotMetaKey` viven en shared/domain/tours/types.ts. Se vuelve a
// exportar `SlotMetaKey` para los archivos de la hoja que lo importan de aquí.
export type { SlotMetaKey };

// Claves de `meta` con texto propio de la agenda de Bruselas.
export type BruMetaKey = Extract<
  keyof TourMeta,
  "visitaOTour" | "almuerzo" | "cena" | "transporte" | "contactoTransporte"
>;

// ─── COLUMNAS ───────────────────────────────────────────────────────────────
export interface Option {
  value: string;
  label: string;
}

// Opciones de los desplegables + nombres de guías (para rechazos).
export interface Ctx {
  providers: Option[];
  operators: Option[];
  leaders: Option[];
  guidesById: Map<string, GuideRef>;
}

export type Kind = "text" | "number" | "date" | "select" | "guide" | "readonly";

export interface Column {
  key: string;
  label: string;
  width: number;
  kind: Kind;
  fixed?: boolean; // siempre visible y pegada a la izquierda
  center?: boolean;
  slot?: GuideSlot;
  required?: boolean; // select sin opción vacía
  multiline?: boolean; // en el modal de edición, ocupa todo el ancho
  value: (e: CalendarEvent) => string;
  options?: (ctx: Ctx) => Option[];
  // null = valor inválido o sin cambios → no se guarda
  toPatch?: (raw: string) => TourUpdateInput | null;
  // Si devuelve false, esa celda no se edita para ese tour
  editable?: (e: CalendarEvent) => boolean;
  render?: (e: CalendarEvent, ctx: Ctx) => ReactNode;
}

// ─── ESTADO DE LA REJILLA ───────────────────────────────────────────────────
// Referencia a un elemento que vale igual con los tipos de React 18 y 19
// (`RefObject<T>` cambió entre ambos).
export interface ElRef<T> {
  readonly current: T | null;
}

// Hacia dónde salta el cursor al terminar de editar una celda.
export type Move = "down" | "right" | "left" | null;

export interface GridCell {
  id: string; // id del tour (fila)
  k: string; // key de la columna
}

export interface EditingCell extends GridCell {
  initial?: string; // texto con el que se empieza a editar (al teclear sobre la celda)
}

export interface PickerState {
  id: string;
  slot: GuideSlot;
  anchor: DOMRect;
}

export interface Toast {
  kind: "ok" | "error";
  msg: string;
}

export interface SheetStats {
  byStatus: Record<string, number>;
  pax: number;
  noGuide: number;
}
