import {
  AlertTriangle,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import AgendaPicker from "./AgendaPicker";
import { PX } from "./constants";
import EditRowModal from "./EditRowModal";
import { isEdited } from "./helpers";
import PreviewPanel from "./PreviewPanel";
import ResultView from "./ResultView";
import { useDocumentImport } from "./useDocumentImport";

interface UploadTourDocumentModalProps {
  onClose: () => void;
}

// ─── CARGAR DOCUMENTO (EXCEL) ───────────────────────────────────────────────
// Sube el Excel de Bespoke o de EME Travel (el formato se detecta solo), se ve
// una vista previa y se puede editar cada tour antes de que se guarde nada.
export default function UploadTourDocumentModal({
  onClose,
}: UploadTourDocumentModalProps) {
  const doc = useDocumentImport();
  const { step, file, result, errorMsg, refreshing, adding, busy, items } = doc;
  const { editingItem, editingIndex } = doc;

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
            doc.wide ? "sm:max-w-3xl" : "sm:max-w-xl",
          ].join(" ")}
        >
          {/* Cabecera */}
          <div
            className={`flex items-center gap-3 ${PX} py-3 sm:py-4 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4`}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
              <FileSpreadsheet size={17} />
            </div>
            <h2 className="flex-1 min-w-0 text-base font-bold leading-tight">
              {doc.title}
            </h2>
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
            {errorMsg && step === "preview" && (
              <div
                className={`flex items-center gap-2 text-sm text-error bg-error/10 ${PX} py-2.5`}
              >
                <AlertTriangle size={15} className="shrink-0" />
                <span className="break-words">{errorMsg}</span>
              </div>
            )}

            {/* Paso 1: elegir archivo */}
            {(step === "pick" || step === "loading") && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <p className="text-xs text-neutral-500">
                  Sube el Excel de Bespoke (GRUPO / TTL PAX / TOUR LEADER / TEL.
                  / BRUJAS / HR) o el de EME Travel (Fecha Brujas / Circuito /
                  Guía / Pasajeros circuito): el formato se detecta solo. Verás
                  una vista previa y podrás editar cada tour antes de que se
                  guarde nada. Las filas con Tour Leader "Cancelado" se
                  descartan automáticamente.
                </p>
                <AgendaPicker
                  value={doc.agenda}
                  onChange={doc.changeAgenda}
                  disabled={step === "loading"}
                />
                <label className="border-2 border-dashed border-neutral-200 rounded-3xl p-8 min-h-56 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-primary/50 hover:bg-neutral-50 transition-colors">
                  {step === "loading" ? (
                    <span className="loading loading-spinner loading-md text-primary" />
                  ) : (
                    <FileSpreadsheet size={28} className="text-neutral-400" />
                  )}
                  <span className="text-sm font-medium text-neutral-700 text-center break-all">
                    {step === "loading"
                      ? "Leyendo archivo..."
                      : file
                        ? file.name
                        : "Toca para elegir un archivo"}
                  </span>
                  <span className="text-[11px] text-neutral-400">.xlsx</span>
                  <input
                    type="file"
                    accept=".xlsx"
                    className="hidden"
                    disabled={step === "loading"}
                    onChange={(e) =>
                      void doc.handleFile(e.target.files?.[0] ?? null)
                    }
                  />
                </label>
              </div>
            )}

            {/* Paso 2: vista previa */}
            {step === "preview" && (
              <PreviewPanel
                agenda={doc.agenda}
                onAgenda={doc.changeAgenda}
                disabled={refreshing || adding}
                sheetNames={doc.sheetNames}
                sheets={doc.sheets}
                selectedSheet={doc.selectedSheet}
                onSelectSheet={doc.selectSheet}
                result={result}
                items={items}
                groups={doc.groups}
                editedCount={doc.editedCount}
                pendingLeaders={doc.pendingLeaders}
                newLeaderRows={doc.newLeaderRows}
                adding={adding}
                onAddLeaders={doc.addLeaders}
                onUseSimilar={doc.applySimilar}
                onEdit={doc.setEditingIndex}
              />
            )}

            {/* Paso 3: confirmando */}
            {step === "confirming" && (
              <div className="flex flex-col items-center gap-3 py-12">
                <span className="loading loading-spinner loading-md text-primary" />
                <span className="text-sm text-neutral-500">
                  Guardando tours...
                </span>
              </div>
            )}

            {/* Paso 4: hecho */}
            {step === "done" && doc.confirmSummary && (
              <ResultView summary={doc.confirmSummary} />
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
          </div>

          {/* Pie */}
          <div
            className={`grid grid-cols-2 gap-2 sm:gap-3 ${PX} pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 border-t border-neutral-100 shrink-0`}
          >
            {step === "done" ? (
              <button onClick={onClose} className="btn btn-primary col-span-2">
                Cerrar
              </button>
            ) : (
              <>
                <button
                  onClick={onClose}
                  disabled={busy}
                  className="btn btn-outline disabled:opacity-30"
                >
                  Cancelar
                </button>
                <button
                  onClick={doc.handleConfirm}
                  disabled={!doc.canConfirm}
                  className="btn btn-primary disabled:opacity-30 gap-2"
                >
                  <Upload size={15} />
                  Confirmar
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Modal de edición: va después en el DOM y con z mayor, queda encima. */}
      {editingItem && editingIndex !== null && (
        <EditRowModal
          key={`${doc.selectedSheet}-${editingIndex}`}
          item={editingItem}
          edited={isEdited(editingItem)}
          onSave={(r) => doc.saveEdit(editingIndex, r)}
          onRestore={() => doc.restoreEdit(editingIndex)}
          onRemove={() => doc.removeRow(editingIndex)}
          onClose={() => doc.setEditingIndex(null)}
        />
      )}
    </>
  );
}
