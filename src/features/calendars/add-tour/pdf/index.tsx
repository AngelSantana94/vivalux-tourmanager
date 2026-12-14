import { useRef } from "react";
import {
  AlertTriangle,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { ACCEPTED_MIME, MAX_FILE_MB, PX } from "./constants";
import EditDayModal from "./EditDayModal";
import FileStep from "./FileStep";
import { isEdited } from "./helpers";
import PreviewPanel from "./PreviewPanel";
import ResultView from "./ResultView";
import { usePdfImport } from "./usePdfImport";

interface AddTourPdfModalProps {
  onClose: () => void;
}

// ─── AÑADIR TOUR DESDE PDF ──────────────────────────────────────────────────
// Sube el PDF (o una captura) del correo con el itinerario, la IA lo lee (un
// tour por día) y se muestra una vista previa editable antes de guardar nada.
export default function AddTourPdfModal({ onClose }: AddTourPdfModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pdf = usePdfImport();
  const {
    step,
    file,
    read,
    preview,
    items,
    settings,
    busy,
    inPreview,
    errorMsg,
    refreshing,
    editingItem,
    editingIndex,
  } = pdf;

  return (
    <>
      <div
        className="fixed inset-0 z-[100] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) onClose();
        }}
      >
        {/* Móvil: pantalla completa y sin márgenes. Portátil: modal centrado. */}
        <div
          className={[
            "bg-white text-neutral-900 w-full h-dvh sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden rounded-none sm:rounded-3xl sm:shadow-2xl",
            inPreview ? "sm:max-w-3xl" : "sm:max-w-xl",
          ].join(" ")}
        >
          {/* Cabecera */}
          <div
            className={`flex items-center gap-3 ${PX} py-3 sm:py-4 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4`}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
              <FileText size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold leading-tight">{pdf.title}</h2>
              {step === "pick" && (
                <p className="text-xs text-neutral-500 mt-0.5">
                  Sube el PDF del correo (o una captura). Todo se puede editar
                  antes de guardar.
                </p>
              )}
            </div>
            {refreshing && (
              <Loader2 size={15} className="animate-spin text-neutral-400" />
            )}
            <button
              onClick={onClose}
              disabled={busy}
              className="btn btn-ghost btn-sm btn-square disabled:opacity-40"
              aria-label="Cerrar"
            >
              <X size={18} />
            </button>
          </div>

          {/* Contenido */}
          <div className="flex-1 overflow-y-auto">
            {errorMsg && step !== "error" && (
              <div
                className={`flex items-center gap-2 text-sm text-error bg-error/10 ${PX} py-2.5`}
              >
                <AlertTriangle size={15} className="shrink-0" />
                <span className="break-words">{errorMsg}</span>
              </div>
            )}

            {/* Elegir archivo */}
            {step === "pick" && (
              <div className={`${PX} py-3 sm:py-5`}>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="w-full min-h-64 border-2 border-dashed border-neutral-200 rounded-3xl flex flex-col items-center justify-center gap-3 hover:border-primary/50 hover:bg-neutral-50 transition-colors"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center">
                    <FileText size={22} className="text-neutral-500" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold">Seleccionar PDF</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      PDF, PNG, JPG o WEBP · máx. {MAX_FILE_MB} MB
                    </p>
                  </div>
                  <span className="btn btn-sm btn-outline gap-2">
                    <Upload size={15} />
                    Elegir archivo
                  </span>
                </button>
              </div>
            )}

            {/* Archivo elegido / leyendo */}
            {pdf.showFile && file && (
              <FileStep
                file={file}
                step={step}
                busy={busy}
                settings={settings}
                onSettings={pdf.setSettings}
              />
            )}

            {/* Error */}
            {step === "error" && errorMsg && (
              <div className={`${PX} py-3`}>
                <div className="flex items-center gap-2 text-sm text-error bg-error/10 rounded-2xl px-3 py-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span className="break-words">{errorMsg}</span>
                </div>
              </div>
            )}

            {/* Vista previa */}
            {inPreview && preview && read && (
              <PreviewPanel
                preview={preview}
                items={items}
                groups={pdf.groups}
                settings={settings}
                onSettings={pdf.setSettings}
                onCommitSettings={(s) => void pdf.refresh(items, s)}
                disabled={busy}
                refreshing={refreshing}
                fileCode={pdf.fileCode}
                onFileCode={pdf.setFileCode}
                onApplyFileCode={pdf.applyFileCode}
                editedCount={pdf.editedCount}
                newLeaderNames={pdf.newLeaderNames}
                onEdit={pdf.setEditingIndex}
                onAddDay={pdf.addDay}
              />
            )}

            {/* Hecho */}
            {step === "done" && pdf.confirmResult && (
              <ResultView result={pdf.confirmResult} />
            )}

            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_MIME.join(",")}
              className="hidden"
              onChange={(e) => {
                void pdf.handleFile(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </div>

          {/* Pie */}
          {step !== "pick" && (
            <div
              className={`grid grid-cols-2 gap-2 sm:gap-3 ${PX} pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 border-t border-neutral-100 shrink-0`}
            >
              {step === "done" ? (
                <button
                  onClick={onClose}
                  className="btn btn-primary col-span-2"
                >
                  Cerrar
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={pdf.reset}
                    disabled={busy}
                    className="btn btn-outline disabled:opacity-30"
                  >
                    Cambiar archivo
                  </button>

                  {inPreview ? (
                    <button
                      type="button"
                      onClick={pdf.handleConfirm}
                      disabled={!pdf.canConfirm}
                      className="btn btn-primary disabled:opacity-30 gap-2"
                    >
                      {step === "saving" ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Upload size={15} />
                      )}
                      {step === "saving" ? "Guardando..." : "Confirmar"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={pdf.handleContinue}
                      disabled={busy}
                      className="btn btn-primary gap-2"
                    >
                      {busy ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Sparkles size={15} />
                      )}
                      {busy ? "Procesando..." : "Continuar"}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal de edición: va después en el DOM y con z mayor, queda encima. */}
      {editingItem && editingIndex !== null && (
        <EditDayModal
          key={editingIndex}
          item={editingItem}
          edited={isEdited(editingItem)}
          onSave={(t) => pdf.saveEdit(editingIndex, t)}
          onRestore={() => pdf.restoreEdit(editingIndex)}
          onRemove={() => pdf.removeRow(editingIndex)}
          onClose={() => pdf.setEditingIndex(null)}
        />
      )}
    </>
  );
}
