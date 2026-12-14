// ─── CONFIRMACIÓN PARA CANCELAR ────────────────────────────────────────────
export function ConfirmCancelDialog({
  onCancel,
  onConfirm,
  saving,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  saving: boolean;
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div className="relative w-full max-w-sm bg-base-100 rounded-2xl shadow-2xl p-5 flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-amber-100 text-amber-700">
            <span className="text-lg">⚠️</span>
          </div>
          <div className="flex flex-col gap-1 pt-1">
            <h3 className="text-base font-bold leading-tight">Cancelar tour</h3>
            <p className="text-sm opacity-70 leading-snug">
              El tour quedará marcado como "Cancelado". Puedes reactivarlo
              cuando quieras.
            </p>
          </div>
        </div>
        <div className="flex gap-2 justify-end pt-1">
          <button
            onClick={onCancel}
            className="btn btn-sm btn-outline border-base-content/20"
          >
            Volver
          </button>
          <button
            onClick={onConfirm}
            disabled={saving}
            className="btn btn-sm btn-error text-white disabled:opacity-40"
          >
            {saving ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              "Cancelar tour"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CONFIRMACIÓN PARA ELIMINAR ────────────────────────────────────────────
export function ConfirmDeleteDialog({
  tourName,
  onCancel,
  onConfirm,
  deleting,
}: {
  tourName: string;
  onCancel: () => void;
  onConfirm: () => void;
  deleting: boolean;
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={deleting ? undefined : onCancel}
      />
      <div className="relative w-full max-w-sm bg-base-100 rounded-2xl shadow-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-bold leading-tight">Eliminar tour</h3>
          <p className="text-sm opacity-70 leading-snug">
            Vas a eliminar "{tourName}" definitivamente, junto con sus
            asignaciones. Esta acción no se puede deshacer. Si solo quieres
            quitarlo del calendario, usa Cancelar tour.
          </p>
        </div>
        <div className="flex gap-2 justify-end pt-1">
          <button
            onClick={onCancel}
            disabled={deleting}
            className="btn btn-sm btn-outline border-base-content/20"
          >
            Volver
          </button>
          <button
            onClick={onConfirm}
            disabled={deleting}
            className="btn btn-sm bg-slate-900 text-white hover:bg-slate-800 border-slate-800 disabled:opacity-40"
          >
            {deleting ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              "Eliminar"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
