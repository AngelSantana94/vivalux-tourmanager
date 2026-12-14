import { useEffect, useState } from "react";
import { Pencil, RotateCcw, Trash2, X } from "lucide-react";
import type { PhotoTour } from "../../services/tourPhoto.types";
import { PX } from "./constants";
import type { Item } from "./types";

// ─── MODAL DE EDICIÓN DE UN TOUR ────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado.
export default function EditPhotoModal({
  item,
  edited,
  onSave,
  onRestore,
  onRemove,
  onClose,
}: {
  item: Item;
  edited: boolean;
  onSave: (t: PhotoTour) => void;
  onRestore: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const c = item.cur;
  const [f, setF] = useState({
    tour_type: c.tour_type ?? "",
    service_id: c.service_id ?? "",
    guide: c.guide ?? "",
    phone: c.phone ?? "",
    date: c.date && /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : "",
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (k: keyof typeof f) => (v: string) =>
    setF((p) => ({ ...p, [k]: v }));
  const nn = (s: string) => (s.trim() === "" ? null : s.trim());

  const input =
    "input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300";
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ph-edit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-neutral-900 w-full h-dvh sm:h-auto sm:max-h-[90vh] sm:max-w-md flex flex-col overflow-hidden rounded-none sm:rounded-3xl sm:shadow-2xl">
        <div
          className={`flex items-center gap-3 ${PX} py-3 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3`}
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <Pencil size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="ph-edit-title" className="text-base font-bold">
              Editar tour
            </h2>
            <p className="text-[11px] text-neutral-500 font-mono truncate">
              {item.orig.service_id ?? "sin ID"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn btn-ghost btn-sm btn-square"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        <div className={`flex-1 overflow-y-auto ${PX} py-4`}>
          <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:gap-x-3">
            <div className="col-span-2">
              <label htmlFor="p-type" className={label}>
                Tipo de tour
              </label>
              <input
                id="p-type"
                value={f.tour_type}
                onChange={(e) => set("tour_type")(e.target.value)}
                className={input}
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="p-id" className={label}>
                ID
              </label>
              <input
                id="p-id"
                value={f.service_id}
                onChange={(e) => set("service_id")(e.target.value)}
                className={`${input} font-mono`}
                placeholder="Vacío: se genera uno"
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="p-guide" className={label}>
                Tour leader
              </label>
              <input
                id="p-guide"
                value={f.guide}
                onChange={(e) => set("guide")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="p-phone" className={label}>
                Teléfono
              </label>
              <input
                id="p-phone"
                inputMode="tel"
                value={f.phone}
                onChange={(e) => set("phone")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="p-date" className={label}>
                Fecha
              </label>
              <input
                id="p-date"
                type="date"
                value={f.date}
                onChange={(e) => set("date")(e.target.value)}
                className={input}
              />
            </div>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 ${PX} py-3 border-t border-neutral-100 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]`}
        >
          <button
            type="button"
            onClick={onRemove}
            className="btn btn-ghost btn-sm gap-1 text-error"
          >
            <Trash2 size={14} /> Quitar
          </button>
          {edited && (
            <button
              type="button"
              onClick={onRestore}
              className="btn btn-ghost btn-sm gap-1"
            >
              <RotateCcw size={14} /> Restaurar
            </button>
          )}
          <button onClick={onClose} className="btn btn-ghost btn-sm ml-auto">
            Cancelar
          </button>
          <button
            onClick={() =>
              onSave({
                tour_type: nn(f.tour_type),
                service_id: nn(f.service_id),
                guide: nn(f.guide),
                phone: nn(f.phone),
                date: nn(f.date),
              })
            }
            className="btn btn-primary btn-sm"
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
