import { useState, type MouseEvent } from "react";

// Burbuja flotante con el texto de la nota de un día (solo escritorio).
export function useNoteBubble() {
  const [bubble, setBubble] = useState({ text: "", x: 0, y: 0, show: false });

  function show(event: MouseEvent<HTMLElement>, text: string) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(
      Math.max(rect.left + rect.width / 2, 140),
      window.innerWidth - 140,
    );
    setBubble({ text, x, y: rect.top, show: true });
  }

  function hide() {
    setBubble((current) => ({ ...current, show: false }));
  }

  return { bubble, show, hide };
}
