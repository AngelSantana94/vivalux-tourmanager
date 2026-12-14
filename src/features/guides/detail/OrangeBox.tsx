import type { ReactNode } from "react";
import { Loader2, Pencil, Save } from "lucide-react";
import { ORANGE_GRADIENT } from "./constants";

// ─── CAJA NARANJA (Días fijos / Notas) CON LÁPIZ PARA EDITAR ────────────────
export default function OrangeBox({
  title,
  icon,
  editing,
  saving,
  onEdit,
  onCancel,
  onSave,
  editor,
  children,
}: {
  title: string;
  icon: ReactNode;
  editing: boolean;
  saving: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  editor: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="relative flex flex-col gap-3 overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-orange-200/60"
      style={{ background: ORANGE_GRADIENT }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/20 blur-2xl"
      />

      <div className="relative flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="opacity-90">{icon}</span>
          <span className="truncate text-[11px] font-bold uppercase tracking-widest opacity-90">
            {title}
          </span>
        </div>

        {!editing && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Editar ${title}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 transition hover:bg-white/30 active:scale-95"
          >
            <Pencil size={14} />
          </button>
        )}
      </div>

      <div className="relative">
        {editing ? (
          <div className="flex flex-col gap-3">
            {editor}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCancel}
                disabled={saving}
                className="flex-1 rounded-xl bg-white/20 py-2 text-xs font-bold transition hover:bg-white/30 active:scale-95 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-xs font-bold text-orange-600 transition hover:bg-white/90 active:scale-95 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Guardar
              </button>
            </div>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
