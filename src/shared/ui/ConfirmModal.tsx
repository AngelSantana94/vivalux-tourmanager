import { useState, type ReactNode } from "react";
import ModalShell, { BTN_BLACK, BTN_WHITE } from "./ModalShell";

// ─── CONFIRMACIÓN ───────────────────────────────────────────────────────────
// Quien lo usa guarda un `ConfirmState` y lo pinta con <ConfirmModal/>. Mientras
// `onConfirm` se ejecuta el modal queda bloqueado; al terminar (bien o mal) se
// cierra solo, así que `onConfirm` debe avisar de sus errores por su cuenta.
export interface ConfirmState {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => Promise<void>;
}

export default function ConfirmModal({
  state,
  onClose,
}: {
  state: ConfirmState;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    try {
      await state.onConfirm();
    } finally {
      onClose();
    }
  }

  return (
    <ModalShell title={state.title} onClose={busy ? () => {} : onClose}>
      <div className="px-5 py-4 text-sm leading-relaxed overflow-y-auto">
        {state.body}
      </div>
      <div className="flex justify-end gap-2 px-5 py-3 border-t border-base-content/10">
        <button
          type="button"
          className={BTN_WHITE}
          onClick={onClose}
          disabled={busy}
        >
          {state.cancelLabel ?? "Cancelar"}
        </button>
        <button
          type="button"
          className={BTN_BLACK}
          onClick={accept}
          disabled={busy}
        >
          {busy && <span className="loading loading-spinner loading-xs" />}
          {state.confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
