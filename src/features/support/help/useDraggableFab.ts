import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

// Botón flotante arrastrable con ratón, dedo o lápiz (Pointer Events).
//  · Un toque sin mover abre; arrastrar más de 5 px lo mueve y NO abre.
//  · Se queda dentro de la pantalla y recuerda dónde lo dejaste (localStorage,
//    solo comodidad: si no está disponible simplemente no se recuerda).
const MARGIN = 8;
const THRESHOLD = 5;

type Pos = { x: number; y: number };

function readPos(key: string): Pos | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return typeof p?.x === "number" && typeof p?.y === "number" ? p : null;
  } catch {
    return null;
  }
}

export function useDraggableFab(storageKey: string, size: number) {
  const [pos, setPos] = useState<Pos | null>(() => readPos(storageKey));
  const [dragging, setDragging] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const st = useRef({ active: false, moved: false, sx: 0, sy: 0, ox: 0, oy: 0 });

  const clamp = useCallback(
    (x: number, y: number): Pos => ({
      x: Math.min(Math.max(MARGIN, x), Math.max(MARGIN, window.innerWidth - size - MARGIN)),
      y: Math.min(Math.max(MARGIN, y), Math.max(MARGIN, window.innerHeight - size - MARGIN)),
    }),
    [size],
  );

  // Si cambia el tamaño de la ventana (o se gira el móvil), no se queda fuera.
  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clamp(p.x, p.y) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clamp]);

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    st.current = { active: true, moved: false, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top };
    el.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = st.current;
    if (!s.active) return;
    const dx = e.clientX - s.sx;
    const dy = e.clientY - s.sy;
    if (!s.moved && Math.hypot(dx, dy) < THRESHOLD) return;
    if (!s.moved) {
      s.moved = true;
      setDragging(true);
    }
    setPos(clamp(s.ox + dx, s.oy + dy));
  };

  const finish = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = st.current;
    if (!s.active) return;
    s.active = false;
    try {
      ref.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ya liberado */
    }
    if (s.moved) {
      setDragging(false);
      setPos((p) => {
        if (p) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(p));
          } catch {
            /* sin almacenamiento: no se recuerda */
          }
        }
        return p;
      });
    }
  };

  // true si el "click" que llega es el final de un arrastre (hay que ignorarlo)
  const consumeDragClick = (): boolean => {
    const was = st.current.moved;
    st.current.moved = false;
    return was;
  };

  return {
    ref,
    dragging,
    consumeDragClick,
    style: {
      touchAction: "none" as const,
      ...(pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : {}),
    },
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
    },
  };
}
