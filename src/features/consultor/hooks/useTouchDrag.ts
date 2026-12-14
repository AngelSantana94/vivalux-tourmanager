import { useCallback, useRef } from "react";
import type { TouchEvent } from "react";

// Arrastrar el botón flotante con el dedo (solo táctil). Mueve el elemento
// directamente por estilo; no recuerda la posición. `isDragging` evita que el
// toque final se interprete como "abrir".
export function useTouchDrag() {
  const btnRef = useRef<HTMLButtonElement>(null);
  const dragPos = useRef({ x: 0, y: 0, startX: 0, startY: 0 });
  const isDragging = useRef(false);

  const onTouchStart = useCallback((e: TouchEvent) => {
    const t = e.touches[0];
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragPos.current = {
      x: rect.left,
      y: rect.top,
      startX: t.clientX,
      startY: t.clientY,
    };
    isDragging.current = true;
  }, []);

  const onTouchMove = useCallback((e: TouchEvent) => {
    if (!isDragging.current || !btnRef.current) return;
    const t = e.touches[0];
    const dx = t.clientX - dragPos.current.startX;
    const dy = t.clientY - dragPos.current.startY;
    const newX = Math.max(
      0,
      Math.min(window.innerWidth - 64, dragPos.current.x + dx),
    );
    const newY = Math.max(
      0,
      Math.min(window.innerHeight - 64, dragPos.current.y + dy),
    );
    btnRef.current.style.left = `${newX}px`;
    btnRef.current.style.top = `${newY}px`;
    btnRef.current.style.right = "auto";
    btnRef.current.style.bottom = "auto";
  }, []);

  const onTouchEnd = useCallback(() => {
    isDragging.current = false;
  }, []);

  return { btnRef, isDragging, onTouchStart, onTouchMove, onTouchEnd };
}
