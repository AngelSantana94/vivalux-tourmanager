import { supabase } from "../../../lib/supabaseClient";

// ─── BRIEFING (archivos con las instrucciones del día) ──────────────────────
//  · Archivos: bucket privado `tour-briefings` (ruta `<tour_id>/<archivo>`).
//  · Referencia: tabla `tour_briefings` (UNA FILA POR ARCHIVO, clave `id`).
// Los enlaces son firmados y caducan a la hora; se vuelven a pedir al abrir el tour.
// Ver briefing.sql y briefing-multi.sql para la tabla, el bucket y las políticas.
const BRIEFING_BUCKET = "tour-briefings";
const BRIEFING_MAX_BYTES = 10 * 1024 * 1024;
const BRIEFING_MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // Fotos y capturas (el iPhone convierte las HEIC a JPG al elegirlas).
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

// Para el selector de archivos: sale de BRIEFING_MIME, así nunca se desajusta.
export const BRIEFING_ACCEPT = [
  ...Object.keys(BRIEFING_MIME).map((ext) => `.${ext}`),
  ...new Set(Object.values(BRIEFING_MIME)),
].join(",");

export interface BriefingFile {
  id: string;
  path: string;
  name: string;
  uploadedAt: string | null;
  viewUrl: string | null;
  downloadUrl: string | null;
}

export async function fetchBriefingFiles(
  tourId: string,
): Promise<BriefingFile[]> {
  const { data, error } = await supabase
    .from("tour_briefings")
    .select("id, path, file_name, uploaded_at")
    .eq("tour_id", tourId)
    .order("uploaded_at", { ascending: true });
  if (error) throw new Error(error.message);

  const store = supabase.storage.from(BRIEFING_BUCKET);

  return Promise.all(
    (data ?? []).map(async (row) => {
      const [view, dl] = await Promise.all([
        store.createSignedUrl(row.path, 3600),
        store.createSignedUrl(row.path, 3600, { download: row.file_name }),
      ]);
      return {
        id: row.id,
        path: row.path,
        name: row.file_name,
        uploadedAt: row.uploaded_at,
        viewUrl: view.data?.signedUrl ?? null,
        downloadUrl: dl.data?.signedUrl ?? null,
      };
    }),
  );
}

// Sube UN archivo. `index` evita choques de nombre cuando se eligen varios a la vez.
// Los mensajes de error siguen en español fijo (pendiente de i18n).
export async function uploadBriefingFile(
  tourId: string,
  file: File,
  index: number,
): Promise<void> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  if (!(ext in BRIEFING_MIME)) {
    throw new Error("formato no admitido (PDF, Word o foto).");
  }
  if (file.size > BRIEFING_MAX_BYTES) {
    throw new Error("pesa más de 10 MB.");
  }

  const safe = file.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .slice(-80);
  const path = `${tourId}/${Date.now()}-${index}-${safe}`;

  const store = supabase.storage.from(BRIEFING_BUCKET);
  const { error: upErr } = await store.upload(path, file, {
    contentType: BRIEFING_MIME[ext],
    upsert: false,
  });
  if (upErr) throw new Error(upErr.message);

  const { error: rowErr } = await supabase.from("tour_briefings").insert({
    tour_id: tourId,
    path,
    file_name: file.name,
    uploaded_at: new Date().toISOString(),
  });
  if (rowErr) {
    await store.remove([path]); // no dejar el archivo huérfano
    throw new Error(rowErr.message);
  }
}

export async function removeBriefingFile(
  file: Pick<BriefingFile, "id" | "path">,
): Promise<void> {
  const { error } = await supabase
    .from("tour_briefings")
    .delete()
    .eq("id", file.id);
  if (error) throw new Error(error.message);

  await supabase.storage.from(BRIEFING_BUCKET).remove([file.path]);
}
