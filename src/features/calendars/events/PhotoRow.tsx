// Un tipo de adjunto de un guía.
import { useRef, useState } from "react";
import { Camera, ExternalLink, FileText, Loader2, X } from "lucide-react";
import { errorMessage, type KindConfig } from "./attachmentsConfig";

export default function PhotoRow({
  config,
  urls,
  canManage,
  onUpload,
  onRemove,
}: {
  config: KindConfig;
  urls: string[];
  canManage: boolean;
  onUpload: (file: File) => Promise<void>;
  onRemove: (url: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onUpload(file);
    } catch (err) {
      console.error(`Error subiendo ${config.label}:`, err);
      setError(errorMessage(err, "No se pudo subir. Inténtalo de nuevo."));
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleRemove(url: string) {
    setBusy(true);
    setError(null);
    try {
      await onRemove(url);
    } catch (err) {
      console.error(`Error quitando ${config.label}:`, err);
      setError(errorMessage(err, "No se pudo quitar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-start gap-3 px-5 py-3 border-b border-base-content/5 last:border-none">
      <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-cyan-100 text-cyan-600">
        {config.icon}
      </div>
      <span className="text-[11px] font-bold opacity-40 uppercase tracking-wide w-28 shrink-0 pt-2.5">
        {config.label}
      </span>

      <div className="flex-1 min-w-0 flex flex-col gap-1.5 pt-1.5">
        {urls.length === 0 ? (
          <span className="text-sm opacity-40">Sin subir</span>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {urls.map((url) => (
              <span key={url} className="flex items-center gap-1">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-cyan-700 hover:text-cyan-800 flex items-center gap-1"
                >
                  {config.itemLabel}
                  <ExternalLink size={13} />
                </a>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleRemove(url)}
                    disabled={busy}
                    title="Quitar"
                    className="opacity-30 hover:opacity-70 disabled:opacity-20"
                  >
                    <X size={13} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
        {error && <span className="text-xs text-error">{error}</span>}
      </div>

      {canManage && (
        <div className="relative mt-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            disabled={busy}
            className="btn btn-ghost btn-xs disabled:opacity-40"
          >
            {busy ? (
              <Loader2 size={14} className="animate-spin" />
            ) : urls.length > 0 ? (
              "Cambiar"
            ) : (
              "Subir"
            )}
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-base-content/10 bg-base-100 shadow-lg p-1 flex flex-col">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm justify-start gap-2"
                  onClick={() => {
                    setMenuOpen(false);
                    cameraRef.current?.click();
                  }}
                >
                  <Camera size={14} /> Hacer foto
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm justify-start gap-2"
                  onClick={() => {
                    setMenuOpen(false);
                    fileRef.current?.click();
                  }}
                >
                  <FileText size={14} /> Elegir archivo
                </button>
              </div>
            </>
          )}

          {/* Cámara directa (en escritorio abre el selector normal) */}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFile(e.target.files)}
          />
          {/* Galería / archivos (el voucher también admite PDF) */}
          <input
            ref={fileRef}
            type="file"
            accept={config.accept}
            className="hidden"
            onChange={(e) => handleFile(e.target.files)}
          />
        </div>
      )}
    </div>
  );
}
