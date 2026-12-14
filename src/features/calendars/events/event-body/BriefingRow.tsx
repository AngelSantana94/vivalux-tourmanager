import { useRef, type ChangeEvent } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { BRIEFING_ACCEPT } from "../../services/tourBriefings.adapter";
import { ROW_BOX, ROW_LABEL } from "./constants";
import { useBriefingFiles } from "./useBriefingFiles";

const BTN = "btn btn-sm btn-outline rounded-xl gap-1.5";

// ─── BRIEFING (archivos con las instrucciones del día) ──────────────────────
// Aparece en TODOS los tours. La coordinadora puede subir uno o varios archivos
// (PDF, Word o foto/captura: p. ej. "10:00-12:00 tour por Bruselas, 13:45 tren
// a Gante…") y el guía los abre o los descarga. Todavía NO está conectado al Sheet.
export default function BriefingRow({
  tourId,
  isAdmin,
}: {
  tourId: string;
  isAdmin: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { files, loading, busy, errors, addFiles, removeFile } =
    useBriefingFiles(tourId);

  function handlePick(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = ""; // permite volver a elegir el mismo archivo
    void addFiles(picked);
  }

  return (
    <div className={ROW_BOX}>
      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-violet-100 text-violet-600">
        <FileText size={16} />
      </div>

      <span className={ROW_LABEL}>Briefing</span>

      <div className="flex-1 min-w-0 flex flex-col gap-2 pt-1.5">
        {loading ? (
          <span className="loading loading-spinner loading-sm" />
        ) : (
          <>
            {files.length === 0 && !isAdmin && (
              <span className="text-sm font-medium opacity-60">
                Sin archivos todavía
              </span>
            )}

            {files.map((file) => (
              <div
                key={file.id}
                className="flex flex-col gap-2 rounded-xl border border-base-content/10 bg-base-200/40 p-2.5"
              >
                <div className="min-w-0">
                  <span className="block break-words text-sm font-semibold">
                    {file.name}
                  </span>
                  {file.uploadedAt && (
                    <span className="block text-[11px] opacity-45">
                      Subido el{" "}
                      {new Date(file.uploadedAt).toLocaleDateString("es-ES", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {file.viewUrl && (
                    <a
                      href={file.viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={BTN}
                    >
                      <ExternalLink size={14} />
                      Abrir
                    </a>
                  )}
                  {file.downloadUrl && (
                    <a href={file.downloadUrl} className={BTN}>
                      <Download size={14} />
                      Descargar
                    </a>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeFile(file)}
                      aria-label={`Quitar ${file.name}`}
                      className="btn btn-sm btn-square btn-ghost rounded-xl border border-base-content/15 text-error disabled:opacity-40"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {isAdmin && (
              <div className="flex flex-col items-start gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                  className={`${BTN} disabled:opacity-40`}
                >
                  {busy ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Plus size={14} />
                  )}
                  Añadir archivo
                </button>
                <span className="text-[11px] opacity-45">
                  PDF, Word o foto, hasta 10 MB cada uno.
                </span>
              </div>
            )}
          </>
        )}

        {errors.length > 0 && (
          <div className="flex flex-col gap-0.5">
            {errors.map((msg, i) => (
              <span
                key={i}
                className="text-xs font-semibold text-error break-words"
              >
                {msg}
              </span>
            ))}
          </div>
        )}

        {isAdmin && (
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={BRIEFING_ACCEPT}
            onChange={handlePick}
            className="hidden"
          />
        )}
      </div>
    </div>
  );
}
