import { useEffect, useState } from "react";
import { AlertTriangle, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import type { DocumentRow } from "../../services/documentTours.types";
import { PX } from "./constants";
import { hhmm } from "./helpers";
import type { Item } from "./types";

// ─── MODAL DE EDICIÓN DE UN TOUR ────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado.
export default function EditRowModal({
  item,
  edited,
  onSave,
  onRestore,
  onRemove,
  onClose,
}: {
  item: Item;
  edited: boolean;
  onSave: (r: DocumentRow) => void;
  onRestore: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const c = item.cur;
  const [f, setF] = useState({
    grupo: c.grupo ?? "",
    date: c.date ?? "",
    start_time: hhmm(c.start_time) ?? "",
    pax: c.pax != null ? String(c.pax) : "",
    phone: c.phone ?? "",
    leader: c.leader ?? "",
  });
  const [err, setErr] = useState<string | null>(null);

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

  function handleSave() {
    if (!f.date) return setErr("La fecha es obligatoria.");
    const paxStr = f.pax.trim();
    const pax = paxStr === "" ? null : Number(paxStr);
    if (pax !== null && (!Number.isInteger(pax) || pax < 0 || pax > 999)) {
      return setErr("Los pax tienen que ser un número entero.");
    }
    // ...c conserva operator y source_leader (los pone la edge, no se editan aquí)
    onSave({
      ...c,
      grupo: nn(f.grupo),
      date: f.date,
      start_time: nn(f.start_time),
      pax,
      phone: nn(f.phone),
      leader: nn(f.leader),
    });
  }

  const input =
    "input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300";
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-edit-title"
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
            <h2 id="doc-edit-title" className="text-base font-bold">
              Editar tour
            </h2>
            <p className="text-[11px] text-neutral-500 font-mono truncate">
              {item.orig.grupo ?? "Sin ID"}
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
          {err && (
            <div className="alert alert-error text-sm py-2 mb-3">
              <AlertTriangle size={16} />
              <span>{err}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:gap-x-3">
            <div className="col-span-2">
              <label htmlFor="d-grupo" className={label}>
                Grupo / ID
              </label>
              <input
                id="d-grupo"
                value={f.grupo}
                onChange={(e) => set("grupo")(e.target.value)}
                className={`${input} font-mono`}
                placeholder="Vacío: Sin ID (se genera uno)"
              />
            </div>
            <div>
              <label htmlFor="d-date" className={label}>
                Fecha
              </label>
              <input
                id="d-date"
                type="date"
                value={f.date}
                onChange={(e) => set("date")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="d-time" className={label}>
                Hora
              </label>
              <input
                id="d-time"
                type="time"
                value={f.start_time}
                onChange={(e) => set("start_time")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="d-pax" className={label}>
                Pax
              </label>
              <input
                id="d-pax"
                type="number"
                inputMode="numeric"
                min={0}
                value={f.pax}
                onChange={(e) => set("pax")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="d-phone" className={label}>
                Teléfono
              </label>
              <input
                id="d-phone"
                inputMode="tel"
                value={f.phone}
                onChange={(e) => set("phone")(e.target.value)}
                className={input}
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="d-leader" className={label}>
                Tour leader
              </label>
              <input
                id="d-leader"
                value={f.leader}
                onChange={(e) => set("leader")(e.target.value)}
                className={input}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-neutral-500">
            {c.operator
              ? `El operador (${c.operator}) lo fija el formato del documento. `
              : "El operador se deduce del ID. "}
            Si dejas el ID vacío, se genera uno a partir de la fecha y el tour
            leader.
          </p>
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
          <button onClick={handleSave} className="btn btn-primary btn-sm">
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
