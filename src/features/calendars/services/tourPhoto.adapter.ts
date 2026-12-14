import { supabase } from "../../../lib/supabaseClient";
import { fixPhonePrefix } from "../../../shared/utils/phonePrefix";
import { readEdgeError } from "./readEdgeError";
import { PHOTO_SCHEMA, PHOTO_PROMPT } from "./tourPhoto.prompt";
import {
  PHOTO_FIELDS,
  type PhotoConfirmResult,
  type PhotoPreview,
  type PhotoReadResult,
  type PhotoTour,
  type PhotoUnknownColumn,
} from "./tourPhoto.types";

// ─── TOURS DESDE FOTO (Gemini + edge import-tour-photo) ──────────────────────
// TEMPORAL: Gemini se llama directo desde el front con la clave personal en
// VITE_GEMINI_API_KEY (entorno de desarrollo). Cuando la lectura pase a la
// edge, solo hay que reemplazar readToursFromImage por una llamada a ella.
const GEMINI_MODEL = "gemini-3.1-flash-lite";
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY as
  string | undefined;
const PHOTO_FN = "import-tour-photo";

// Respuesta de Gemini según PHOTO_SCHEMA (sin validar).
interface GeminiRow {
  tour_type?: string | null;
  service_id?: string | null;
  guide?: string | null;
  phone?: string | null;
  date?: string | null;
  cancelled: boolean;
}

interface GeminiTable {
  column_order?: string[];
  unknown_columns?: PhotoUnknownColumn[];
  rows?: GeminiRow[];
}

const photoStr = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v.trim() : null;

export async function readToursFromImage(
  dataUrl: string,
): Promise<PhotoReadResult> {
  if (!GEMINI_API_KEY) {
    throw new Error(
      "Falta VITE_GEMINI_API_KEY en el .env (y reiniciar el servidor de desarrollo).",
    );
  }

  const m = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!m) throw new Error("Imagen inválida");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: PHOTO_PROMPT },
              { inline_data: { mime_type: m[1], data: m[2] } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: PHOTO_SCHEMA,
        },
      }),
    },
  );

  if (!res.ok) {
    throw new Error(
      `Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  }

  const text = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini no devolvió contenido.");

  let parsed: GeminiTable;
  try {
    parsed = JSON.parse(text) as GeminiTable;
  } catch {
    throw new Error("La respuesta de Gemini no es JSON válido.");
  }

  const columnOrder: string[] = parsed.column_order ?? [];
  const tours: PhotoTour[] = [];
  let cancelledCount = 0;

  for (const row of parsed.rows ?? []) {
    if (row.cancelled) {
      cancelledCount++; // los tachados no se suben
      continue;
    }
    const tour: PhotoTour = {
      tour_type: photoStr(row.tour_type),
      service_id: photoStr(row.service_id),
      guide: photoStr(row.guide),
      phone: fixPhonePrefix(photoStr(row.phone)),
      date: photoStr(row.date),
    };
    if (Object.values(tour).every((v) => v === null)) continue; // ruido
    tours.push(tour);
  }

  return {
    tours,
    cancelledCount,
    unknownColumns: parsed.unknown_columns ?? [],
    missingColumns: PHOTO_FIELDS.filter((f) => !columnOrder.includes(f)),
    columnOrder,
  };
}

export async function previewPhotoTours(
  tours: PhotoTour[],
): Promise<PhotoPreview> {
  const { data, error } = await supabase.functions.invoke(PHOTO_FN, {
    body: { action: "preview", tours },
  });
  if (error) throw new Error(await readEdgeError(error));
  if (data?.error) throw new Error(data.error);
  return {
    rows: data.rows ?? [],
    rejected: data.rejected ?? [],
    newLeaders: data.newLeaders ?? [],
    newTourTypes: data.newTourTypes ?? [],
    summary: data.summary,
  };
}

export async function confirmPhotoTours(
  tours: PhotoTour[],
): Promise<PhotoConfirmResult> {
  const { data, error } = await supabase.functions.invoke(PHOTO_FN, {
    body: { action: "confirm", tours },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  if (data.errors?.length) throw new Error(data.errors.join(" | "));
  return {
    inserted: data.inserted,
    filled: data.filled,
    unchanged: data.unchanged,
    generatedIds: data.generatedIds,
    rejected: data.rejected ?? [],
  };
}

export async function addPhotoLeaders(
  leaders: { name: string; phone: string | null }[],
): Promise<void> {
  const { data, error } = await supabase.functions.invoke(PHOTO_FN, {
    body: { action: "add_leaders", leaders },
  });
  if (error) throw new Error(await readEdgeError(error));
  if (data?.error) throw new Error(data.error);
}
