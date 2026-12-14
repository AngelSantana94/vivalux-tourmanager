import { supabase } from "../../../lib/supabaseClient";
import type {
  DocumentAgenda,
  DocumentConfirmSummary,
  DocumentNewLeader,
  DocumentPreviewResult,
  DocumentRow,
  DocumentSheetResult,
} from "./documentTours.types";
import { readEdgeError } from "./readEdgeError";

// ─── TOURS DESDE UN EXCEL (edge import-tour-document) ───────────────────────
// `preview` lee el archivo (una pestaña = una hoja) y dice qué se haría;
// `preview_rows` recalcula la vista previa con las filas ya editadas;
// `add_leaders` da de alta tour leaders nuevos y `confirm` guarda los tours.
// La edge recalcula IDs, estados y avisos en cada llamada.

const FN = "import-tour-document";

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(FN, { body });
  if (error) throw new Error(await readEdgeError(error));
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export function previewDocument(
  fileBase64: string,
  agenda: DocumentAgenda,
): Promise<Partial<DocumentPreviewResult>> {
  return call<Partial<DocumentPreviewResult>>({
    action: "preview",
    fileBase64,
    agenda,
  });
}

export function previewDocumentRows(
  rows: DocumentRow[],
  agenda: DocumentAgenda,
): Promise<DocumentSheetResult> {
  return call<DocumentSheetResult>({ action: "preview_rows", agenda, rows });
}

export async function addDocumentLeaders(
  leaders: DocumentNewLeader[],
): Promise<void> {
  await call<unknown>({
    action: "add_leaders",
    leaders: leaders.map((l) => ({ name: l.name, phone: l.phone })),
  });
}

// Si la edge devuelve errores al guardar, se lanzan juntos como un solo Error.
export async function confirmDocument(
  rows: DocumentRow[],
  agenda: DocumentAgenda,
): Promise<DocumentConfirmSummary> {
  const data = await call<{
    inserted: number;
    filled: number;
    unchanged: number;
    warnings?: string[];
    unmatchedOperators?: string[];
    errors?: string[];
    sheet?: { error?: string | null };
  }>({ action: "confirm", agenda, rows });
  if (data.errors?.length) throw new Error(data.errors.join(" | "));

  return {
    inserted: data.inserted ?? 0,
    filled: data.filled ?? 0,
    unchanged: data.unchanged ?? 0,
    warnings: data.warnings ?? [],
    unmatchedOperators: data.unmatchedOperators ?? [],
    sheetError: data.sheet?.error ?? null,
  };
}
