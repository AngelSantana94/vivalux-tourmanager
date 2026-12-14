import { useEffect, useState } from "react";
import { AlertTriangle, Pencil, RotateCcw, X } from "lucide-react";
import type { WhatsappPreviewRow } from "../../services/whatsappTours.types";
import { EDITABLE_FIELDS, PERIODS } from "./constants";
import type { WhatsappRowOverride } from "./types";

// ─── MODAL DE EDICIÓN DE UN TOUR ────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado normal.
export default function EditTourModal({
  original,
  current,
  edited,
  onSave,
  onRestore,
  onClose,
}: {
  original: WhatsappPreviewRow;
  current: WhatsappPreviewRow;
  edited: boolean;
  onSave: (ov: WhatsappRowOverride) => void;
  onRestore: () => void;
  onClose: () => void;
}) {
  const [f, setF] = useState({
    date: current.date ?? "",
    tour_type: current.tour_type ?? "",
    operator: current.operator ?? "",
    period: current.period ?? "",
    arrival: current.arrival ?? "",
    pax: current.pax != null ? String(current.pax) : "",
    leader: current.leader ?? "",
    notes: current.notes ?? "",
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

  function handleSave() {
    if (!f.date) return setErr("La fecha es obligatoria.");
    if (!f.tour_type.trim()) return setErr("El tipo de tour es obligatorio.");
    const paxStr = f.pax.trim();
    const pax = paxStr === "" ? null : Number(paxStr);
    if (pax !== null && (!Number.isInteger(pax) || pax < 0)) {
      return setErr("Los pax tienen que ser un número entero.");
    }

    const next = {
      date: f.date,
      tour_type: f.tour_type.trim(),
      operator: f.operator.trim() || null,
      period: f.period.trim() || null,
      arrival: f.arrival.trim() || null,
      pax,
      leader: f.leader.trim() || null,
      notes: f.notes.trim() || null,
    };

    // Solo se guarda lo que difiere de lo que detectó el parser.
    const ov: Record<string, unknown> = {};
    const orig = original as unknown as Record<string, unknown>;
    for (const k of EDITABLE_FIELDS) {
      const before = orig[k] ?? null;
      if (next[k] !== before) ov[k] = next[k];
    }
    onSave(ov as WhatsappRowOverride);
  }

  const input = "input input-bordered input-sm w-full rounded-xl";
  const label =
    "text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] mb-1 block";

  return (
    <div
      className="modal modal-open p-0 sm:p-4 items-stretch sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-edit-title"
    >
      <div className="modal-box p-0 flex flex-col overflow-hidden w-full h-dvh max-h-none max-w-none rounded-none sm:h-auto sm:max-h-[92dvh] sm:max-w-xl sm:rounded-2xl">
        <div className="flex items-center gap-3 px-2 sm:px-5 py-3 border-b border-base-content/10 shrink-0">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <Pencil size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <h2
              id="wa-edit-title"
              className="text-sm font-extrabold uppercase tracking-[0.1em]"
            >
              Editar tour
            </h2>
            <p className="text-[11px] opacity-45 mt-0.5 font-mono truncate">
              {original.service_id}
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

        <div className="flex-1 overflow-y-auto px-2 sm:px-5 py-4">
          {err && (
            <div className="alert alert-error text-sm py-2 mb-3">
              <AlertTriangle size={16} />
              <span>{err}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:gap-x-3">
            <div>
              <label htmlFor="e-date" className={label}>
                Fecha
              </label>
              <input
                id="e-date"
                type="date"
                value={f.date}
                onChange={(e) => set("date")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="e-period" className={label}>
                Periodo
              </label>
              <select
                id="e-period"
                value={f.period}
                onChange={(e) => set("period")(e.target.value)}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="">Sin indicar</option>
                {PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2">
              <label htmlFor="e-type" className={label}>
                Tipo de tour
              </label>
              <input
                id="e-type"
                value={f.tour_type}
                onChange={(e) => set("tour_type")(e.target.value)}
                className={input}
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="e-op" className={label}>
                Operador
              </label>
              <input
                id="e-op"
                value={f.operator}
                onChange={(e) => set("operator")(e.target.value)}
                className={input}
              />
            </div>

            <div>
              <label htmlFor="e-pax" className={label}>
                Pax
              </label>
              <input
                id="e-pax"
                type="number"
                inputMode="numeric"
                min={0}
                value={f.pax}
                onChange={(e) => set("pax")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="e-arrival" className={label}>
                Hora
              </label>
              <input
                id="e-arrival"
                type="time"
                value={f.arrival}
                onChange={(e) => set("arrival")(e.target.value)}
                className={input}
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="e-leader" className={label}>
                Guía correo (TL)
              </label>
              <input
                id="e-leader"
                value={f.leader}
                onChange={(e) => set("leader")(e.target.value)}
                className={input}
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="e-notes" className={label}>
                Notas
              </label>
              <textarea
                id="e-notes"
                value={f.notes}
                onChange={(e) => set("notes")(e.target.value)}
                className="textarea textarea-bordered w-full min-h-28 rounded-xl text-sm leading-snug"
              />
            </div>
          </div>

          <p className="mt-3 text-xs opacity-50">
            El ID del tour no se edita. Los cambios se aplican al importar.
          </p>
        </div>

        <div className="flex items-center gap-2 px-2 sm:px-5 py-3 border-t border-base-content/10 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {edited && (
            <button
              onClick={onRestore}
              className="btn btn-ghost btn-sm gap-1"
              type="button"
            >
              <RotateCcw size={14} /> Restaurar
            </button>
          )}
          <button onClick={onClose} className="btn btn-ghost btn-sm ml-auto">
            Cancelar
          </button>
          <button onClick={handleSave} className="btn btn-primary btn-sm">
            Guardar cambios
          </button>
        </div>
      </div>

      <div
        className="modal-backdrop bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />
    </div>
  );
}
