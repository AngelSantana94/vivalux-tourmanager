import { useMemo, type ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { GuideDragHandleContext, useIsMobile } from "./GuideDragHandle";

interface DraggableGuideProps {
  id: string;
  children: ReactNode;
}

export default function DraggableGuide({ id, children }: DraggableGuideProps) {
  const isMobile = useIsMobile();

  const {
    attributes,
    listeners,
    setNodeRef: setDraggableRef,
    setActivatorNodeRef,
    isDragging,
  } = useDraggable({
    id,
  });

  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id,
  });

  const setNodeRef = (node: HTMLElement | null) => {
    setDraggableRef(node);
    setDroppableRef(node);
  };

  // Solo en móvil: el avatar de GuideButton recibe estos listeners.
  const handle = useMemo(
    () => (isMobile ? { listeners, setActivatorNodeRef } : null),
    [isMobile, listeners, setActivatorNodeRef],
  );

  return (
    <div
      ref={setNodeRef}
      // Escritorio: toda la tarjeta es el agarre (como hasta ahora).
      // Móvil: la tarjeta NO lleva listeners ni touch-none, así el dedo sobre
      // ella sigue haciendo scroll con normalidad.
      {...(isMobile ? {} : listeners)}
      {...(isMobile ? {} : attributes)}
      className={[
        "relative min-w-0 select-none",
        isMobile ? "" : "touch-none cursor-grab active:cursor-grabbing",
        "transition-all duration-150",
        isDragging ? "z-50 opacity-30" : "opacity-100",
      ].join(" ")}
    >
      {/* Indicador de posición al pasar por encima */}
      {isOver && !isDragging && (
        <div className="pointer-events-none absolute -left-1.5 top-1/2 z-20 h-[70%] w-[3px] -translate-y-1/2 rounded-full bg-primary" />
      )}

      <GuideDragHandleContext.Provider value={handle}>
        {children}
      </GuideDragHandleContext.Provider>
    </div>
  );
}
