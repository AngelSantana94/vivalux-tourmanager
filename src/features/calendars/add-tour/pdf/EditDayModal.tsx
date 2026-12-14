import { useEffect, useState } from "react";
import { Pencil, RotateCcw, Trash2, X } from "lucide-react";
import type { PdfTour } from "../../services/pdfTours.types";
import { PERIODS, PX } from "./constants";
import type { Item } from "./types";

// ─── MODAL DE EDICIÓN DE UN DÍA ─────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado.
export default function EditDayModal({
  item,
  edited,
  onSave,
  onRestore,
  onRemove,
  onClose,
}: {
  item: Item;
  edited: boolean;
  onSave: (t: PdfTour) => void;
  onRestore: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const c = item.cur;
  const [f, setF] = useState({
    service_id: c.service_id ?? "",
    date: c.date && /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : "",
    city: c.city ?? "",
    tour_type: c.tour_type ?? "",
    pax: c.pax == null ? "" : String(c.pax),
    period: c.period,
    meeting_point: c.meeting_point ?? "",
    visita_o_tour: c.visita_o_tour ?? "",
    almuerzo: c.almuerzo ?? "",
    cena: c.cena ?? "",
    transporte: c.transporte ?? "",
    contacto_transporte: c.contacto_transporte ?? "",
    notes: c.notes ?? "",
    guide: c.guide ?? "",
    phone: c.phone ?? "",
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
  // Vacío => null. Los textos largos conservan los saltos de línea.
  const nn = (s: string) => (s.trim() === "" ? null : s.trim());

  const input =
    "input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300";
  const area =
    "textarea textarea-bordered w-full rounded-xl bg-white border-neutral-300 text-sm leading-snug";
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";

  const text = (
    id: string,
    k: keyof typeof f,
    title: string,
    opts?: { mono?: boolean; placeholder?: string; span2?: boolean },
  ) => (
    <div className={opts?.span2 === false ? "" : "col-span-2"}>
      <label htmlFor={id} className={label}>
        {title}
      </label>
      <input
        id={id}
        value={f[k]}
        onChange={(e) => set(k)(e.target.value)}
        className={`${input} ${opts?.mono ? "font-mono" : ""}`}
        placeholder={opts?.placeholder}
      />
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[110] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-edit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-neutral-900 w-full h-dvh sm:h-auto sm:max-h-[92vh] sm:max-w-lg flex flex-col overflow-hidden rounded-none sm:rounded-3xl sm:shadow-2xl">
        <div
          className={`flex items-center gap-3 ${PX} py-3 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3`}
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <Pencil size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="pdf-edit-title" className="text-base font-bold">
              Editar día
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
            {text("d-id", "service_id", "ID", {
              mono: true,
              placeholder: "Vacío: se genera uno",
            })}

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
              <label htmlFor="d-pax" className={label}>
                Pax
              </label>
              <input
                id="d-pax"
                type="number"
                min={0}
                inputMode="numeric"
                value={f.pax}
                onChange={(e) => set("pax")(e.target.value)}
                className={input}
              />
            </div>

            {text("d-city", "city", "Ciudad", { span2: false })}
            {text("d-type", "tour_type", "Tipo de tour", { span2: false })}

            <div className="col-span-2">
              <span className={label}>Franja horaria</span>
              <div className="grid grid-cols-4 gap-1.5">
                {PERIODS.map((p) => (
                  <label
                    key={p.value}
                    className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-xl border px-1 text-center leading-tight transition ${
                      f.period === p.value
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="pdf-period"
                      className="hidden"
                      checked={f.period === p.value}
                      onChange={() => setF((x) => ({ ...x, period: p.value }))}
                    />
                    <span className="text-xs font-bold">{p.label}</span>
                    <span className="text-[10px] opacity-60">{p.hint}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <label htmlFor="d-meet" className={label}>
                Hora y punto de encuentro
              </label>
              <textarea
                id="d-meet"
                rows={2}
                value={f.meeting_point}
                onChange={(e) => set("meeting_point")(e.target.value)}
                className={area}
              />
            </div>

            {text("d-visit", "visita_o_tour", "Visita o tour")}
            {text("d-lunch", "almuerzo", "Almuerzo", { span2: false })}
            {text("d-dinner", "cena", "Cena", { span2: false })}
            {text("d-transp", "transporte", "Transporte", { span2: false })}
            {text("d-ctransp", "contacto_transporte", "Contacto transporte", {
              span2: false,
            })}

            <div className="col-span-2">
              <label htmlFor="d-notes" className={label}>
                Notas / itinerario
              </label>
              <textarea
                id="d-notes"
                rows={8}
                value={f.notes}
                onChange={(e) => set("notes")(e.target.value)}
                className={area}
              />
            </div>

            {text("d-guide", "guide", "Guía acompañante o cliente", {
              span2: false,
            })}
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
                service_id: nn(f.service_id),
                date: nn(f.date),
                city: nn(f.city),
                tour_type: nn(f.tour_type),
                pax:
                  f.pax.trim() === "" ? null : Math.max(0, Number(f.pax) || 0),
                period: f.period,
                meeting_point: nn(f.meeting_point),
                visita_o_tour: nn(f.visita_o_tour),
                almuerzo: nn(f.almuerzo),
                cena: nn(f.cena),
                transporte: nn(f.transporte),
                contacto_transporte: nn(f.contacto_transporte),
                notes: nn(f.notes),
                guide: nn(f.guide),
                phone: nn(f.phone),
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
