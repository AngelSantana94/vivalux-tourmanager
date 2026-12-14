import {
  AlertTriangle,
  ArrowLeft,
  ClipboardPaste,
  Loader2,
  MessageCircle,
  X,
} from "lucide-react";
import { formatDay } from "../formatDay";
import EditTourModal from "./EditTourModal";
import PreviewRow from "./PreviewRow";
import ResultView from "./ResultView";
import SummaryChips from "./SummaryChips";
import { useWhatsappImport } from "./useWhatsappImport";

interface AddTourWhatsappModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Se llama tras una importación correcta, para que la pantalla recargue tours.
  onImported?: () => void | Promise<void>;
}

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────
export default function AddTourWhatsappModal({
  isOpen,
  onClose,
  onImported,
}: AddTourWhatsappModalProps) {
  const m = useWhatsappImport({ isOpen, onClose, onImported });
  const { step, loading, error, preview, result, edits } = m;
  const { editingOriginal, editingCurrent } = m;

  if (!isOpen) return null;

  return (
    <>
      <div
        className="modal modal-open p-0 sm:p-4 items-stretch sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-modal-title"
      >
        {/* Móvil: pantalla completa y sin márgenes. Portátil: modal centrado. */}
        <div className="modal-box p-0 flex flex-col overflow-hidden w-full h-dvh max-h-none max-w-none rounded-none sm:h-auto sm:max-h-[92dvh] sm:max-w-3xl sm:rounded-2xl">
          {/* ── Cabecera ── */}
          <div className="flex items-center gap-3 px-2 sm:px-5 py-3 sm:py-4 border-b border-base-content/10 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-emerald-100 text-emerald-600">
              <MessageCircle size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <h2
                id="wa-modal-title"
                className="text-sm font-extrabold uppercase tracking-[0.1em]"
              >
                Añadir tours desde WhatsApp
              </h2>
              <p className="text-[11px] opacity-45 mt-0.5">
                Visolume · pega el mensaje tal cual lo recibes
              </p>
            </div>
            <button
              onClick={m.handleClose}
              disabled={loading}
              className="btn btn-ghost btn-sm btn-square disabled:opacity-40"
              aria-label="Cerrar"
            >
              <X size={16} />
            </button>
          </div>

          {/* ── Contenido ── */}
          <div className="flex-1 overflow-y-auto">
            {error && (
              <div className="alert alert-error rounded-none text-sm py-2.5 px-2 sm:px-4">
                <AlertTriangle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* Paso 1: pegar */}
            {step === "paste" && (
              <div className="p-2 sm:p-5 flex flex-col gap-3 min-h-full">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="wa-text"
                    className="text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] flex-1"
                  >
                    Mensaje
                  </label>
                  <button
                    onClick={m.handlePaste}
                    disabled={loading}
                    className="btn btn-ghost btn-xs gap-1"
                  >
                    <ClipboardPaste size={13} /> Pegar
                  </button>
                </div>
                <textarea
                  id="wa-text"
                  value={m.text}
                  onChange={(e) => m.setText(e.target.value)}
                  placeholder={
                    "OCTUBRE\n\n01/10\n\n🔹 Brujas V.E. – SPT\n• 33 pax\n• Expediente: 429139\n• TL: Domingo Martínez"
                  }
                  className="textarea textarea-bordered w-full flex-1 min-h-64 rounded-xl bg-base-100 text-sm font-mono leading-snug"
                  autoFocus
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <label
                    htmlFor="wa-year"
                    className="text-[11px] font-bold opacity-40 uppercase tracking-[0.08em]"
                  >
                    Año
                  </label>
                  <input
                    id="wa-year"
                    type="number"
                    min={m.currentYear - 1}
                    max={m.currentYear + 2}
                    value={m.year}
                    onChange={(e) => m.setYear(Number(e.target.value))}
                    className="input input-bordered input-sm w-24 rounded-xl"
                  />
                  <span className="text-xs opacity-40">
                    El mensaje trae día y mes; el año se toma de aquí.
                  </span>
                </div>
              </div>
            )}

            {/* Paso 2: vista previa */}
            {step === "preview" && preview && (
              <div className="flex flex-col">
                <div className="px-2 sm:px-5 py-3 border-b border-base-content/8 flex flex-col gap-2">
                  <SummaryChips preview={preview} />
                  {m.editedCount > 0 && (
                    <p className="text-xs text-primary">
                      {m.editedCount} tour{m.editedCount === 1 ? "" : "s"}{" "}
                      editado
                      {m.editedCount === 1 ? "" : "s"} a mano.
                    </p>
                  )}
                  {preview.summary.generatedIds > 0 && (
                    <p className="text-xs opacity-50">
                      {preview.summary.generatedIds} tour
                      {preview.summary.generatedIds === 1 ? "" : "s"} sin
                      expediente: se les asignará un ID generado.
                    </p>
                  )}
                  {preview.warnings.map((w) => (
                    <p key={w} className="text-xs text-warning flex gap-1.5">
                      <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                      {w}
                    </p>
                  ))}
                  {preview.ignored.length > 0 && (
                    <details className="text-xs opacity-60">
                      <summary className="cursor-pointer">
                        Líneas ignoradas ({preview.ignored.length})
                      </summary>
                      <ul className="mt-1 list-disc pl-5">
                        {preview.ignored.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>

                {m.rowsByDay.map(([day, rows]) => (
                  <section key={day}>
                    <h3 className="px-2 sm:px-4 py-1.5 bg-base-200 text-[11px] font-extrabold uppercase tracking-[0.08em] opacity-70 sticky top-0 z-10">
                      {formatDay(day)}
                    </h3>
                    {rows.map((r) => (
                      <PreviewRow
                        key={r.index}
                        row={r}
                        edited={r.index in edits}
                        onEdit={() => m.setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                ))}
              </div>
            )}

            {/* Paso 3: resultado */}
            {step === "done" && result && <ResultView result={result} />}
          </div>

          {/* ── Pie ── */}
          <div className="flex items-center gap-2 px-2 sm:px-5 py-3 border-t border-base-content/10 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {step === "paste" && (
              <>
                <button
                  onClick={m.handleClose}
                  disabled={loading}
                  className="btn btn-ghost btn-sm"
                >
                  Cancelar
                </button>
                <button
                  onClick={m.handlePreview}
                  disabled={loading || !m.text.trim()}
                  className="btn btn-primary btn-sm ml-auto gap-2"
                >
                  {loading && <Loader2 size={14} className="animate-spin" />}
                  Revisar
                </button>
              </>
            )}

            {step === "preview" && (
              <>
                <button
                  onClick={m.backToPaste}
                  disabled={loading}
                  className="btn btn-ghost btn-sm gap-1"
                >
                  <ArrowLeft size={14} /> Editar texto
                </button>
                <button
                  onClick={m.handleConfirm}
                  disabled={loading || m.actionable === 0}
                  className="btn btn-primary btn-sm ml-auto gap-2"
                >
                  {loading && <Loader2 size={14} className="animate-spin" />}
                  {m.actionable === 0
                    ? "Nada que importar"
                    : `Importar ${m.actionable} tour${m.actionable === 1 ? "" : "s"}`}
                </button>
              </>
            )}

            {step === "done" && (
              <button
                onClick={m.handleClose}
                className="btn btn-primary btn-sm ml-auto"
              >
                Cerrar
              </button>
            )}
          </div>
        </div>

        <div
          className="modal-backdrop bg-black/40"
          onClick={m.handleClose}
          aria-hidden="true"
        />
      </div>

      {/* Modal de edición: va después en el DOM, así queda por encima. */}
      {editingOriginal && editingCurrent && (
        <EditTourModal
          key={editingOriginal.index}
          original={editingOriginal}
          current={editingCurrent}
          edited={editingOriginal.index in edits}
          onSave={(ov) => m.saveEdit(editingOriginal.index, ov)}
          onRestore={() => m.restoreEdit(editingOriginal.index)}
          onClose={() => m.setEditingIndex(null)}
        />
      )}
    </>
  );
}
