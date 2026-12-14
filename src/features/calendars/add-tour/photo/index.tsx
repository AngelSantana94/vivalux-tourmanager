import { useRef } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { formatDay } from "../formatDay";
import { PX } from "./constants";
import EditPhotoModal from "./EditPhotoModal";
import { isEdited } from "./helpers";
import PhotoRow from "./PhotoRow";
import PreviewHeader from "./PreviewHeader";
import RejectedRow from "./RejectedRow";
import { usePhotoImport } from "./usePhotoImport";

interface AddTourPhotoModalProps {
  onClose: () => void;
}

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────
export default function AddTourPhotoModal({ onClose }: AddTourPhotoModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const m = usePhotoImport();
  const {
    step,
    image,
    read,
    items,
    preview,
    confirmResult,
    errorMsg,
    refreshing,
    busy,
    inPreview,
    editingItem,
    editingIndex,
  } = m;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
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
              <Camera size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold leading-tight">{m.title}</h2>
              {step === "pick" && (
                <p className="text-xs text-neutral-500 mt-0.5">
                  Haz una captura o sube una imagen del documento.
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

            {/* Elegir imagen */}
            {step === "pick" && (
              <div className={`${PX} py-3 sm:py-5`}>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="w-full min-h-64 border-2 border-dashed border-neutral-200 rounded-3xl flex flex-col items-center justify-center gap-3 hover:border-primary/50 hover:bg-neutral-50 transition-colors"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center">
                    <Camera size={22} className="text-neutral-500" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold">Seleccionar captura</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      PNG, JPG o WEBP
                    </p>
                  </div>
                  <span className="btn btn-sm btn-outline gap-2">
                    <ImagePlus size={15} />
                    Elegir imagen
                  </span>
                </button>
              </div>
            )}

            {/* Imagen elegida / leyendo */}
            {m.showImage && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <div className="rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-50">
                  <img
                    src={image!}
                    alt="Documento seleccionado"
                    className="w-full max-h-[50vh] object-contain"
                  />
                </div>
                <div className="flex items-center gap-2 rounded-2xl bg-primary/10 text-primary px-3 py-3 text-xs">
                  {busy ? (
                    <Loader2 size={16} className="shrink-0 animate-spin" />
                  ) : (
                    <Sparkles size={16} className="shrink-0" />
                  )}
                  <span>
                    {step === "reading"
                      ? "Leyendo la imagen..."
                      : step === "checking"
                        ? "Comprobando los tours..."
                        : "La IA detecta las columnas por su contenido, aunque cambie el orden."}
                  </span>
                </div>
              </div>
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
              <div className="flex flex-col">
                <PreviewHeader
                  preview={preview}
                  read={read}
                  editedCount={m.editedCount}
                  pendingLeaders={m.pendingLeaders}
                  pendingTypes={m.pendingTypes}
                  adding={m.adding}
                  onAddLeaders={m.addLeaders}
                  onUseSimilar={m.applySimilar}
                  onAcceptType={m.acceptType}
                />

                {m.groups.map(([day, rows]) => (
                  <section key={day}>
                    <h3
                      className={`${PX} sm:!px-4 py-1.5 bg-neutral-50 text-[11px] font-extrabold uppercase tracking-[0.08em] text-neutral-600 sticky top-0 z-10`}
                    >
                      {formatDay(day)}
                    </h3>
                    {rows.map((r) => (
                      <PhotoRow
                        key={r.index}
                        row={r}
                        edited={!!items[r.index] && isEdited(items[r.index])}
                        newLeader={m.newLeaderRows.has(r.index)}
                        newType={m.newTypeRows.has(r.index)}
                        onEdit={() => m.setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                ))}

                {preview.rejected.length > 0 && (
                  <section>
                    <h3
                      className={`${PX} sm:!px-4 py-1.5 bg-error/10 text-[11px] font-extrabold uppercase tracking-[0.08em] text-error sticky top-0 z-10`}
                    >
                      Rechazados (no se suben)
                    </h3>
                    {preview.rejected.map((r) => (
                      <RejectedRow
                        key={`rej-${r.index}`}
                        row={r}
                        onEdit={() => m.setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                )}
              </div>
            )}

            {/* Hecho */}
            {step === "done" && confirmResult && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <div className="flex items-center gap-2 text-success bg-success/10 rounded-2xl px-3 py-2 text-sm">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>
                    {confirmResult.inserted} nuevo
                    {confirmResult.inserted !== 1 ? "s" : ""} guardado
                    {confirmResult.inserted !== 1 ? "s" : ""}
                    {confirmResult.filled > 0 &&
                      ` · ${confirmResult.filled} completado${
                        confirmResult.filled !== 1 ? "s" : ""
                      }`}
                    {confirmResult.unchanged > 0 &&
                      ` · ${confirmResult.unchanged} ya existía${
                        confirmResult.unchanged !== 1 ? "n" : ""
                      }`}
                    .
                  </span>
                </div>
                {confirmResult.rejected.length > 0 && (
                  <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                    {confirmResult.rejected.length} fila
                    {confirmResult.rejected.length !== 1 ? "s" : ""} rechazada
                    {confirmResult.rejected.length !== 1 ? "s" : ""} (no se
                    subieron).
                  </div>
                )}
              </div>
            )}

            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => m.handleImage(e.target.files?.[0] ?? null)}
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
                    onClick={m.reset}
                    disabled={busy}
                    className="btn btn-outline disabled:opacity-30"
                  >
                    Cambiar imagen
                  </button>

                  {inPreview ? (
                    <button
                      type="button"
                      onClick={m.handleConfirm}
                      disabled={!m.canConfirm}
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
                      onClick={m.handleContinue}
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
        <EditPhotoModal
          key={editingIndex}
          item={editingItem}
          edited={isEdited(editingItem)}
          onSave={(t) => m.saveEdit(editingIndex, t)}
          onRestore={() => m.restoreEdit(editingIndex)}
          onRemove={() => m.removeRow(editingIndex)}
          onClose={() => m.setEditingIndex(null)}
        />
      )}
    </>
  );
}
