import { supabase } from "./Supabase.adapter";

// ─── TOURS DESDE WHATSAPP (edge import-tour-whatsapp) ────────────────────────
// Dos pasos, igual que la foto: `preview` no escribe nada y devuelve qué se
// haría; `confirm` lo hace. La edge recalcula todo con el mismo texto, así que
// solo hay que reenviar el texto y el año, más las ediciones de la admin
// (`overrides`), que se aplican sobre cada fila parseada por su `index`.
//
// Si prefieres tenerlo junto al resto, puedes mover este archivo entero a
// Supabase.adapter.ts (solo hay que quitar el import de arriba).

export type WhatsappRowAction = "insert" | "fill" | "unchanged" | "conflict";

export interface WhatsappRowDiff {
  field: string;
  db: unknown;
  whatsapp: unknown;
}

export interface WhatsappPreviewRow {
  index: number;
  date: string; // YYYY-MM-DD
  service_id: string;
  generated: boolean;
  tour_type: string;
  operator: string | null;
  leader: string | null;
  pax: number | null;
  period: string | null; // "AM" | "PM" | null
  arrival: string | null; // "HH:MM"
  notes: string | null;
  action: WhatsappRowAction;
  fillFields: string[];
  differs: WhatsappRowDiff[];
  assumptions: string[];
  note?: string;
}

// Cambios de la admin sobre una fila. Solo van los campos que cambió (o el
// guía correo emparejado con la BD, junto con su teléfono).
// La clave del mapa es `WhatsappPreviewRow.index`.
export interface WhatsappRowOverride {
  date?: string; // YYYY-MM-DD
  tour_type?: string;
  operator?: string | null;
  period?: string | null;
  arrival?: string | null; // "HH:MM"
  pax?: number | null;
  leader?: string | null;
  leader_phone?: string | null;
  notes?: string | null;
}
export type WhatsappOverrides = Record<number, WhatsappRowOverride>;

export interface WhatsappPreviewSummary {
  toInsert: number;
  toFill: number;
  unchanged: number;
  conflicts: number;
  generatedIds: number;
  withDifferences: number;
}

export interface WhatsappPreview {
  rows: WhatsappPreviewRow[];
  ignored: string[];
  warnings: string[];
  summary: WhatsappPreviewSummary;
}

// Respuesta de append_tours (filas creadas en el Sheet). Todo opcional: la edge
// puede devolver `skipped`, `error` o el detalle según el caso.
export interface WhatsappSheetResult {
  success?: boolean;
  skipped?: boolean;
  reason?: string;
  error?: string;
  created?: number;
  existed?: number;
  failed?: { serviceId: string; reason: string }[];
}

export interface WhatsappConfirmResult {
  inserted: number;
  filled: number;
  unchanged: number;
  conflicts: WhatsappPreviewRow[];
  warnings: string[];
  sheet: WhatsappSheetResult;
  errors: string[];
}

const FN = "import-tour-whatsapp";

// supabase-js solo dice "Edge Function returned a non-2xx status code"; el
// mensaje útil viaja en el cuerpo de la respuesta.
async function readError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const body = await ctx.json();
      if (body?.error) return String(body.error);
    } catch {
      // cuerpo no JSON: se usa el mensaje genérico
    }
  }
  return error instanceof Error ? error.message : "Error inesperado";
}

async function call<T>(
  action: "preview" | "confirm",
  text: string,
  year?: number,
  overrides?: WhatsappOverrides,
): Promise<T> {
  const hasOverrides = !!overrides && Object.keys(overrides).length > 0;
  const { data, error } = await supabase.functions.invoke(FN, {
    body: {
      action,
      text,
      ...(year ? { year } : {}),
      ...(hasOverrides ? { overrides } : {}),
    },
  });
  if (error) throw new Error(await readError(error));
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export async function previewWhatsappTours(
  text: string,
  year?: number,
): Promise<WhatsappPreview> {
  const data = await call<Partial<WhatsappPreview>>("preview", text, year);
  return {
    rows: data.rows ?? [],
    ignored: data.ignored ?? [],
    warnings: data.warnings ?? [],
    summary: data.summary ?? {
      toInsert: 0,
      toFill: 0,
      unchanged: 0,
      conflicts: 0,
      generatedIds: 0,
      withDifferences: 0,
    },
  };
}

export async function confirmWhatsappTours(
  text: string,
  year?: number,
  overrides?: WhatsappOverrides,
): Promise<WhatsappConfirmResult> {
  const data = await call<Partial<WhatsappConfirmResult>>(
    "confirm",
    text,
    year,
    overrides,
  );
  return {
    inserted: data.inserted ?? 0,
    filled: data.filled ?? 0,
    unchanged: data.unchanged ?? 0,
    conflicts: data.conflicts ?? [],
    warnings: data.warnings ?? [],
    sheet: data.sheet ?? {},
    errors: data.errors ?? [],
  };
}
