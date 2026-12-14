import { supabase } from "../../../lib/supabaseClient";
import { readEdgeError } from "./readEdgeError";
import type {
  PdfConfirmResult,
  PdfPreview,
  PdfReadResult,
  PdfSettings,
  PdfTour,
} from "./pdfTours.types";

// ─── TOURS DESDE UN PDF (edge import-tour-pdf) ──────────────────────────────
// Tres acciones: `read` lee el documento con IA (un tour por día), `preview`
// calcula qué se haría con esos tours (IDs, estados, cambios) sin escribir nada
// y `confirm` lo guarda. La edge recalcula todo en cada llamada, así que se le
// reenvían los tours tal como los tiene la coordinadora, con sus ediciones.

const FN = "import-tour-pdf";

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(FN, { body });
  if (error) throw new Error(await readEdgeError(error));
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export function readPdfTours(
  fileBase64: string,
  mimeType: string,
): Promise<PdfReadResult> {
  return call<PdfReadResult>({
    action: "read",
    file_base64: fileBase64,
    mime_type: mimeType,
  });
}

export function previewPdfTours(
  tours: PdfTour[],
  settings: PdfSettings,
): Promise<PdfPreview> {
  return call<PdfPreview>({ action: "preview", tours, settings });
}

export function confirmPdfTours(
  tours: PdfTour[],
  settings: PdfSettings,
): Promise<PdfConfirmResult> {
  return call<PdfConfirmResult>({ action: "confirm", tours, settings });
}
