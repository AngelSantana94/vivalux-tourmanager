import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GuideRef } from "../../../../shared/domain/tours";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

interface PanelPos {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

// Buscador de guías con radios. Independiente de la disponibilidad del día.
// La lista se pinta en un portal con position: fixed, anclada al campo pero
// con su propio ancho (hasta 360 px): así se lee el nombre completo aunque el
// campo sea estrecho (móvil) y la lista no alarga a su padre ni la recorta
// ningún contenedor con overflow. Si abajo no cabe, se abre hacia arriba.
export default function RadioGuidePicker({
  candidates,
  stock,
  onPick,
}: {
  candidates: GuideRef[];
  stock: Record<string, number>;
  onPick: (guide: GuideRef) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PanelPos | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const filtered = candidates.filter((g) => norm(g.name).includes(norm(q)));

  const place = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const margin = 8;
    const width = Math.min(360, vw - margin * 2);
    const left = Math.max(margin, Math.min(r.left, vw - width - margin));
    const below = vh - r.bottom - margin;
    const above = r.top - margin;
    const openUp = below < 200 && above > below;

    setPos(
      openUp
        ? {
            left,
            width,
            bottom: window.innerHeight - r.top + 4,
            maxHeight: Math.max(120, Math.min(300, above - 4)),
          }
        : {
            left,
            width,
            top: r.bottom + 4,
            maxHeight: Math.max(120, Math.min(300, below - 4)),
          },
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (inputRef.current?.contains(t) || panelRef.current?.contains(t))
        return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [open]);

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Buscar guía con radios"
        className="input input-bordered input-sm w-full min-h-10 rounded-xl bg-base-100"
      />

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              left: pos.left,
              width: pos.width,
              top: pos.top,
              bottom: pos.bottom,
              maxHeight: pos.maxHeight,
            }}
            className="z-[10000] overflow-y-auto overscroll-contain rounded-xl border border-base-content/15 bg-base-100 shadow-xl"
          >
            {filtered.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-base-content/50">
                Ningún guía con radios coincide.
              </div>
            ) : (
              filtered.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    onPick(g);
                    setQ("");
                    setOpen(false);
                  }}
                  className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left text-sm font-semibold hover:bg-base-200/60 active:bg-base-200 border-b border-base-content/5 last:border-none"
                >
                  <span className="min-w-0 break-words">{g.name}</span>
                  <span className="shrink-0 pt-0.5 text-[10px] font-bold uppercase text-base-content/40">
                    tiene {stock[g.id] ?? 0}
                  </span>
                </button>
              ))
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
