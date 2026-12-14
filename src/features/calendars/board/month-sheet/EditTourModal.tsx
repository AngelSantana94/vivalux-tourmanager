import { useMemo, useState } from "react";
import type {
  CalendarEvent,
  TourUpdateInput,
} from "../../../../shared/domain/tours";
import ModalShell, {
  BTN_BLACK,
  BTN_WHITE,
} from "../../../../shared/ui/ModalShell";
import { COLUMNS } from "./columns";
import { errMsg, metaOf } from "./helpers";
import type { Ctx } from "./types";

// ─── EDITAR UNA FILA ────────────────────────────────────────────────────────
// Sus campos salen de COLUMNS, así que cualquier columna editable nueva aparece
// aquí sola. Solo se envía lo que cambió.
export default function EditTourModal({
  ev,
  ctx,
  onSave,
  onClose,
}: {
  ev: CalendarEvent;
  ctx: Ctx;
  onSave: (patch: TourUpdateInput) => Promise<void>;
  onClose: () => void;
}) {
  const fields = useMemo(
    () =>
      COLUMNS.filter(
        (c) =>
          c.toPatch &&
          c.kind !== "guide" &&
          c.kind !== "readonly" &&
          (!c.editable || c.editable(ev)),
      ),
    [ev],
  );
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((c) => [c.key, c.value(ev)])),
  );
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const patch: TourUpdateInput = {};
    const bad: string[] = [];
    for (const c of fields) {
      const raw = vals[c.key] ?? "";
      if (raw === c.value(ev)) continue;
      const p = c.toPatch?.(raw);
      if (!p) bad.push(c.label);
      else Object.assign(patch, p);
    }
    if (bad.length) {
      setErr(`Valor no válido en: ${bad.join(", ")}`);
      return;
    }
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await onSave(patch);
      onClose();
    } catch (e) {
      setErr(errMsg(e));
      setBusy(false);
    }
  }

  const input =
    "w-full h-9 px-2.5 text-sm rounded-lg border border-base-content/20 bg-base-100 outline-none focus:border-primary";
  const setVal = (key: string, v: string) =>
    setVals((all) => ({ ...all, [key]: v }));

  return (
    <ModalShell
      title="Editar tour"
      subtitle={`${ev.tour}${metaOf(ev).serviceId ? ` · ${metaOf(ev).serviceId}` : ""}`}
      onClose={busy ? () => {} : onClose}
      wide
    >
      <div className="px-5 py-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
        {fields.map((c) => (
          <label
            key={c.key}
            className={`flex flex-col gap-1 ${c.multiline ? "sm:col-span-2" : ""}`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/55">
              {c.label}
            </span>
            {c.kind === "select" ? (
              <select
                className={input}
                value={vals[c.key] ?? ""}
                onChange={(e) => setVal(c.key, e.target.value)}
              >
                {!c.required && <option value="">—</option>}
                {(c.options?.(ctx) ?? []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : c.multiline ? (
              <textarea
                className={`${input} h-24 py-2 resize-none`}
                value={vals[c.key] ?? ""}
                onChange={(e) => setVal(c.key, e.target.value)}
              />
            ) : (
              <input
                className={input}
                type={
                  c.kind === "number"
                    ? "number"
                    : c.kind === "date"
                      ? "date"
                      : "text"
                }
                min={c.kind === "number" ? 0 : undefined}
                value={vals[c.key] ?? ""}
                onChange={(e) => setVal(c.key, e.target.value)}
              />
            )}
          </label>
        ))}
      </div>
      {err && (
        <p className="px-5 pb-2 text-xs font-medium text-rose-600">{err}</p>
      )}
      <div className="flex justify-end gap-2 px-5 py-3 border-t border-base-content/10">
        <button
          type="button"
          className={BTN_WHITE}
          onClick={onClose}
          disabled={busy}
        >
          Cancelar
        </button>
        <button
          type="button"
          className={BTN_BLACK}
          onClick={submit}
          disabled={busy}
        >
          {busy && <span className="loading loading-spinner loading-xs" />}
          Guardar cambios
        </button>
      </div>
    </ModalShell>
  );
}
