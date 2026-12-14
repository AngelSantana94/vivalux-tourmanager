import { createContext, useEffect, useState } from "react";
import type { DraggableSyntheticListeners } from "@dnd-kit/core";

// Asa de arrastre: solo existe en móvil. DraggableGuide la rellena y
// GuideButton la lee para convertir el avatar en el único punto de agarre.
// En escritorio (o en el DragOverlay) el valor es null y no pasa nada.
export interface GuideDragHandle {
  listeners: DraggableSyntheticListeners;
  setActivatorNodeRef: (node: HTMLElement | null) => void;
}

export const GuideDragHandleContext = createContext<GuideDragHandle | null>(
  null,
);

// Mismo corte que el resto de la app (lg = 1024px).
const MOBILE_QUERY = "(max-width: 1023px)";

export function useIsMobile(query: string = MOBILE_QUERY): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);

  return matches;
}
