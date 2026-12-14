import { X } from "lucide-react";
import TourFormFields from "./TourFormFields";
import { useAddTourForm } from "./useAddTourForm";

interface AddTourManualModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export default function AddTourManualModal(props: AddTourManualModalProps) {
  const state = useAddTourForm(props);
  const { saving, loadingLists, isClub60Tour, handleSave } = state;
  const { open, onClose } = props;

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-3 sm:p-5">
      <div className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-base-100 shadow-2xl">
        {/* HEADER */}
        <div className="flex shrink-0 items-center justify-between border-b border-base-content/10 px-4 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold sm:text-xl">Añadir tour</h2>
            <p className="mt-0.5 text-xs text-base-content/45">
              Crear un tour manualmente
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-circle btn-sm"
            disabled={saving}
          >
            <X size={19} />
          </button>
        </div>

        {/* CONTENT */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <TourFormFields state={state} />
        </div>

        {/* FOOTER */}
        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-base-content/10 bg-base-100 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn btn-ghost w-full rounded-xl sm:w-auto"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loadingLists}
            className="btn btn-primary w-full rounded-xl sm:w-auto"
          >
            {saving ? (
              <>
                <span className="loading loading-spinner loading-sm" />
                Guardando...
              </>
            ) : isClub60Tour ? (
              "Crear los 2 tours"
            ) : (
              "Crear tour"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
