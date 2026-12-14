import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Search, UserMinus } from "lucide-react";
import {
  fetchAssignableGuideIds,
  normalizePeriod,
  type CalendarEvent,
  type GuideRef,
  type GuideSlot,
} from "../../../../shared/domain/tours";
import { SLOTS, SLOT_LABEL } from "./constants";
import { metaOf, norm, slotGuide } from "./helpers";

// ─── SELECTOR DE GUÍA (popover) ─────────────────────────────────────────────
// Solo ofrece a los guías que pueden coger el tour: disponibles esa fecha y
// franja, sin tour que choque, y que no estén ya en otro puesto de este mismo
// tour. Se ancla a la celda desde la que se abrió.
export default function GuidePicker({
  ev,
  slot,
  anchor,
  guidesById,
  onPick,
  onClear,
  onClose,
}: {
  ev: CalendarEvent;
  slot: GuideSlot;
  anchor: DOMRect;
  guidesById: Map<string, GuideRef>;
  onPick: (guideId: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [ids, setIds] = useState<Set<string> | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAssignableGuideIds(ev.date, normalizePeriod(metaOf(ev).period), ev.id)
      .then((s) => {
        if (alive) setIds(s);
      })
      .catch((e: Error) => {
        if (alive) setErr(e.message);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev.id, ev.date]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const current = slotGuide(ev, slot);
  const takenElsewhere = new Set(
    SLOTS.filter((s) => s !== slot)
      .map((s) => slotGuide(ev, s)?.id)
      .filter((x): x is string => !!x),
  );

  const list = [...(ids ?? [])]
    .filter((id) => !takenElsewhere.has(id))
    .map((id) => guidesById.get(id))
    .filter((g): g is GuideRef => !!g && norm(g.name).includes(norm(q)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const W = 270;
  const H = 340;
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - W - 8));
  const below = anchor.bottom + 4;
  const top =
    below + H > window.innerHeight ? Math.max(8, anchor.top - H - 4) : below;

  return createPortal(
    <div className="fixed inset-0 z-[10000]" onMouseDown={onClose}>
      <div
        className="absolute bg-base-100 border border-base-content/15 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        style={{ top, left, width: W, maxHeight: H }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-3 pt-2.5 pb-2 border-b border-base-content/10">
          <p className="text-[11px] font-bold uppercase tracking-wider text-base-content/50">
            {SLOT_LABEL[slot]} · {ev.tour}
          </p>
          <div className="relative mt-2">
            <Search
              size={13}
              className="absolute left-2 top-1/2 -translate-y-1/2 opacity-40"
            />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar guía…"
              className="w-full h-8 pl-7 pr-2 text-xs rounded-lg border border-base-content/15 bg-base-100 outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-1 min-h-[80px]">
          {err ? (
            <p className="px-3 py-3 text-xs text-error">{err}</p>
          ) : ids === null ? (
            <div className="flex justify-center py-6">
              <span className="loading loading-spinner loading-sm text-primary" />
            </div>
          ) : list.length === 0 ? (
            <p className="px-3 py-4 text-xs text-base-content/50 leading-snug">
              {q
                ? "Sin coincidencias."
                : "Nadie disponible en esta franja. Los guías indican su disponibilidad desde la app."}
            </p>
          ) : (
            list.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onPick(g.id)}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-base-200"
              >
                <span className="truncate">{g.name}</span>
                {current?.id === g.id && (
                  <Check size={14} className="text-primary shrink-0" />
                )}
              </button>
            ))
          )}
        </div>

        {current && (
          <button
            type="button"
            onClick={onClear}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 border-t border-base-content/10 hover:bg-rose-50"
          >
            <UserMinus size={14} />
            Quitar a {current.name}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
