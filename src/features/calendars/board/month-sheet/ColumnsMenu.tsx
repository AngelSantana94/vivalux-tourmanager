import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye } from "lucide-react";
import { ACT_BTN } from "./constants";
import { HIDEABLE } from "./columns";

// ─── MENÚ DE COLUMNAS ───────────────────────────────────────────────────────
// Botón "Columnas" + popover con una casilla por columna ocultable. El botón
// avisa de cuántas hay ocultas; en la cabecera de la tabla también queda marca.
export default function ColumnsMenu({
  hidden,
  onToggle,
  onShowAll,
}: {
  hidden: Set<string>;
  onToggle: (key: string) => void;
  onShowAll: () => void;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const hiddenCount = hidden.size;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() =>
          setAnchor(
            anchor ? null : (btnRef.current?.getBoundingClientRect() ?? null),
          )
        }
        className={`${ACT_BTN} ml-auto border-base-content/20 hover:bg-base-200`}
      >
        <Eye size={14} /> Columnas
        {hiddenCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold">
            {hiddenCount} {hiddenCount === 1 ? "oculta" : "ocultas"}
          </span>
        )}
      </button>

      {anchor &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000]"
            onMouseDown={() => setAnchor(null)}
          >
            <div
              className="absolute w-60 max-h-[70vh] flex flex-col bg-base-100 border border-base-content/15 rounded-xl shadow-2xl overflow-hidden"
              style={{
                top: anchor.bottom + 4,
                left: Math.max(
                  8,
                  Math.min(anchor.right - 240, window.innerWidth - 248),
                ),
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-3 py-2 border-b border-base-content/10">
                <p className="text-[11px] font-bold uppercase tracking-wider text-base-content/50">
                  Columnas
                </p>
                <button
                  type="button"
                  disabled={hiddenCount === 0}
                  onClick={onShowAll}
                  className="text-xs font-semibold text-primary disabled:opacity-40"
                >
                  Mostrar todas
                </button>
              </div>
              <div className="overflow-y-auto py-1">
                {HIDEABLE.map((c) => {
                  const on = !hidden.has(c.key);
                  return (
                    <label
                      key={c.key}
                      className="flex items-center gap-2.5 px-3 py-1.5 text-[13px] cursor-pointer hover:bg-base-200"
                    >
                      <input
                        type="checkbox"
                        className="checkbox checkbox-xs"
                        checked={on}
                        onChange={() => onToggle(c.key)}
                      />
                      <span className={on ? "" : "text-base-content/45"}>
                        {c.label}
                      </span>
                    </label>
                  );
                })}
              </div>
              <p className="px-3 py-2 text-[11px] leading-snug text-base-content/50 border-t border-base-content/10">
                Fecha y Tour siempre se ven. Las ocultas quedan marcadas en la
                cabecera.
              </p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
