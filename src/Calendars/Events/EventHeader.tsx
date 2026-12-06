import {
  ArrowLeft,
  Pencil,
  Check,
  Ban,
  CheckCircle2,
  Trash2,
} from "lucide-react";
// ⚠️ AJUSTA ESTA RUTA si hace falta: EventHeader está una carpeta más abajo
// que CalendarHeader (que usa "../login/AuthContext").
import { useAuth } from "../../login/AuthContext";

interface EventHeaderProps {
  onBack: () => void;
  onEdit: () => void;
  editing: boolean;
  isCancelled: boolean;
  onToggleCancel: () => void;
  togglingCancel?: boolean;
  /** Tour finalizado: no se puede editar ni cancelar. */
  locked?: boolean;
  /** Abre la confirmación de borrado (solo admin). */
  onRequestDelete?: () => void;
  deleting?: boolean;
}

export default function EventHeader({
  onBack,
  onEdit,
  editing,
  isCancelled,
  onToggleCancel,
  togglingCancel,
  locked = false,
  onRequestDelete,
  deleting,
}: EventHeaderProps) {
  const { isAdmin } = useAuth();

  // Editar y cancelar: solo la coordinadora y nunca un tour finalizado.
  const canManage = isAdmin && !locked;

  return (
    <>
      {/* ── DESKTOP (sticky + z-40: por debajo del Navbar, que es z-50) ── */}
      <header className="hidden md:flex sticky top-0 z-40 items-center justify-between px-6 py-4 border-b border-base-content/10 bg-base-100 flex-none w-full">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-semibold opacity-70 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
        >
          <ArrowLeft size={16} />
          <span>Volver al calendario</span>
        </button>

        {(canManage || (isAdmin && onRequestDelete)) && (
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && onRequestDelete && (
              <button
                onClick={onRequestDelete}
                disabled={deleting}
                className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.98] transition-all border border-slate-800 shadow-xs cursor-pointer disabled:opacity-40"
              >
                {deleting ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <Trash2 size={14} />
                )}
                Eliminar tour
              </button>
            )}

            {canManage && (
              <>
                <button
                  onClick={onToggleCancel}
                  disabled={togglingCancel}
                  className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.98] transition-all border border-slate-800 shadow-xs cursor-pointer disabled:opacity-40"
                >
                  {togglingCancel ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : isCancelled ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <Ban size={14} />
                  )}
                  {isCancelled ? "Reactivar tour" : "Cancelar tour"}
                </button>

                <button
                  onClick={onEdit}
                  className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.98] transition-all border border-slate-800 shadow-xs cursor-pointer"
                >
                  {editing ? <Check size={14} /> : <Pencil size={14} />}
                  {editing ? "Guardar" : "Editar"}
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* ── MÓVIL ── */}
      <header className="md:hidden sticky top-0 flex items-center px-4 py-3 bg-primary text-white flex-none w-full">
        <div className="flex-1 flex justify-start">
          <button
            onClick={onBack}
            className="flex items-center gap-1 -ml-1.5 pl-1.5 pr-3 py-1.5 rounded-full hover:bg-white/20 transition-colors text-sm font-semibold"
            aria-label="Volver"
          >
            <ArrowLeft size={18} />
            <span>Volver</span>
          </button>
        </div>

        <span className="text-sm font-semibold opacity-90 shrink-0">
          Detalle del tour
        </span>

        <div className="flex-1 flex justify-end">
          <div className="flex items-center gap-1">
            {isAdmin && onRequestDelete && (
              <button
                onClick={onRequestDelete}
                disabled={deleting}
                className="p-1.5 rounded-full hover:bg-white/20 transition-colors disabled:opacity-40"
                aria-label="Eliminar tour"
              >
                {deleting ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <Trash2 size={17} />
                )}
              </button>
            )}

            {canManage && (
              <>
                <button
                  onClick={onToggleCancel}
                  disabled={togglingCancel}
                  className="p-1.5 rounded-full hover:bg-white/20 transition-colors disabled:opacity-40"
                  aria-label={isCancelled ? "Reactivar tour" : "Cancelar tour"}
                >
                  {togglingCancel ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : isCancelled ? (
                    <CheckCircle2 size={17} />
                  ) : (
                    <Ban size={17} />
                  )}
                </button>
                <button
                  onClick={onEdit}
                  className="p-1.5 rounded-full hover:bg-white/20 transition-colors"
                  aria-label={editing ? "Guardar" : "Editar"}
                >
                  {editing ? <Check size={17} /> : <Pencil size={17} />}
                </button>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
