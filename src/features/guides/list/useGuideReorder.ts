import { useEffect, useMemo, useRef, useState } from "react";
import {
  closestCenter,
  pointerWithin,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { saveTierOrder } from "../services/guides.adapter";
import type { Guide } from "../types";
import {
  applySavedOrder,
  flattenTiers,
  planMove,
  type GuidesByTier,
} from "./guideOrder";
import { TIER_IDS, tierOf, type GuideTier } from "./GuideTiers";

// Detección de colisión: primero el elemento exacto bajo el puntero; si no hay
// ninguno, closestCenter como respaldo.
const collisionDetection: CollisionDetection = (args) => {
  const pointerIntersections = pointerWithin(args);
  return pointerIntersections.length > 0
    ? pointerIntersections
    : closestCenter(args);
};

// Arrastrar guías entre categorías y reordenarlos (con estado optimista y
// vuelta atrás si Supabase falla).
export function useGuideReorder({
  guides,
  setGuides,
  byTier,
}: {
  guides: Guide[];
  setGuides: React.Dispatch<React.SetStateAction<Guide[]>>;
  byTier: GuidesByTier;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  // Tras soltar una tarjeta, el navegador puede disparar un click sobre ella.
  // Se ignora durante unos milisegundos para que no abra el detalle sin querer.
  const justDragged = useRef(false);

  // Ratón: el arrastre empieza tras mover 8px. Táctil: hay que mantener
  // pulsado 200ms para no interferir con el scroll.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  // El aviso de error al mover se cierra solo.
  useEffect(() => {
    if (!moveError) return;
    const timer = setTimeout(() => setMoveError(null), 5000);
    return () => clearTimeout(timer);
  }, [moveError]);

  const activeGuide = useMemo(
    () => guides.find((guide) => guide.id === activeId) ?? null,
    [guides, activeId],
  );

  async function moveGuide(
    guideId: string,
    targetTier: GuideTier,
    overGuideId?: string,
  ) {
    const previousGuides = guides;

    const plan = planMove(byTier, guides, guideId, targetTier, overGuideId);
    if (!plan) return;
    const { sourceGuide, sourceTier, nextByTier } = plan;

    // Estado optimista: la UI cambia inmediatamente.
    setGuides(flattenTiers(nextByTier));

    // Se guardan las dos categorías implicadas.
    const tiersToSave: GuideTier[] =
      sourceTier === targetTier ? [targetTier] : [sourceTier, targetTier];

    const saveResults = await Promise.all(
      tiersToSave.map((tier) => saveTierOrder(tier, nextByTier[tier])),
    );

    if (saveResults.some((ok) => !ok)) {
      console.error("No se pudo guardar el movimiento del guía.");
      setGuides(previousGuides);
      setMoveError(
        `No se pudo mover a ${sourceGuide.name}. Inténtalo de nuevo.`,
      );
      return;
    }

    setGuides((current) => applySavedOrder(current, nextByTier));
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);

    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 50);

    const { active, over } = event;
    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);

    const guide = guides.find((item) => item.id === draggedId);
    if (!guide) return;

    // Caso 1: soltado directamente sobre una sección (ids: top, standard, last).
    const overTier = TIER_IDS.find((tier) => tier === overId);
    if (overTier) {
      if (tierOf(guide) === overTier) return;
      void moveGuide(draggedId, overTier);
      return;
    }

    // Caso 2: soltado sobre otra tarjeta; ella decide categoría y posición.
    const overGuide = guides.find((item) => item.id === overId);
    if (!overGuide || draggedId === overId) return;

    void moveGuide(draggedId, tierOf(overGuide), overId);
  }

  return {
    sensors,
    collisionDetection,
    activeGuide,
    moveError,
    handleDragStart,
    handleDragEnd,
    handleDragCancel: () => setActiveId(null),
    wasJustDragged: () => justDragged.current,
  };
}
