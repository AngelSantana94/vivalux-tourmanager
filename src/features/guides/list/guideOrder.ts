import type { Guide } from "../types";
import { TIER_IDS, tierOf, type GuideTier } from "./GuideTiers";

export type GuidesByTier = Record<GuideTier, Guide[]>;

const emptyByTier = (): GuidesByTier => ({ top: [], standard: [], last: [] });

// Para comparar nombres sin importar mayúsculas ni tildes:
// "ángel" encuentra "Angel" y al revés.
export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Guías agrupados por categoría. Dentro de cada una se respeta sort_order; si
// dos guías tienen el mismo (o ningún) sort_order, created_at desempata.
export function groupByTier(guides: Guide[]): GuidesByTier {
  const out = emptyByTier();

  for (const guide of guides) out[tierOf(guide)].push(guide);

  for (const tier of TIER_IDS) {
    out[tier].sort((a, b) => {
      const orderA = a.sort_order ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.sort_order ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;

      const dateA = a.created_at
        ? new Date(a.created_at).getTime()
        : Number.MAX_SAFE_INTEGER;
      const dateB = b.created_at
        ? new Date(b.created_at).getTime()
        : Number.MAX_SAFE_INTEGER;
      return dateA - dateB;
    });
  }

  return out;
}

// Búsqueda por nombre: cada guía que coincide se queda en SU categoría.
export function filterByName(
  byTier: GuidesByTier,
  normalizedQuery: string,
): GuidesByTier {
  const out = emptyByTier();
  for (const tier of TIER_IDS) {
    out[tier] = byTier[tier].filter((guide) =>
      normalizeText(guide.name).includes(normalizedQuery),
    );
  }
  return out;
}

// Reordena/mueve un guía: dentro de su categoría, a otra categoría, o a otra
// categoría colocándolo delante de un guía concreto. No muta nada.
export function planMove(
  byTier: GuidesByTier,
  guides: Guide[],
  guideId: string,
  targetTier: GuideTier,
  overGuideId?: string,
): { sourceGuide: Guide; sourceTier: GuideTier; nextByTier: GuidesByTier } | null {
  const sourceGuide = guides.find((guide) => guide.id === guideId);
  if (!sourceGuide) return null;

  const sourceTier = tierOf(sourceGuide);

  const nextByTier: GuidesByTier = {
    top: [...byTier.top],
    standard: [...byTier.standard],
    last: [...byTier.last],
  };

  // Primero se quita de su categoría actual…
  nextByTier[sourceTier] = nextByTier[sourceTier].filter(
    (guide) => guide.id !== guideId,
  );

  // …y se inserta en la de destino.
  const destination = [...nextByTier[targetTier]];
  let insertIndex = destination.length;

  if (overGuideId && overGuideId !== guideId) {
    const targetIndex = destination.findIndex(
      (guide) => guide.id === overGuideId,
    );
    if (targetIndex !== -1) insertIndex = targetIndex;
  }

  destination.splice(insertIndex, 0, { ...sourceGuide, tier: targetTier });
  nextByTier[targetTier] = destination;

  return { sourceGuide, sourceTier, nextByTier };
}

// Lista completa manteniendo el orden de las secciones (estado optimista).
export function flattenTiers(nextByTier: GuidesByTier): Guide[] {
  return TIER_IDS.flatMap((tier) => nextByTier[tier]).map((guide) => ({
    ...guide,
    tier: tierOf(guide),
  }));
}

// Alinea tier y sort_order locales con lo que se acaba de guardar.
export function applySavedOrder(
  currentGuides: Guide[],
  nextByTier: GuidesByTier,
): Guide[] {
  const updated = new Map<string, Guide>();
  currentGuides.forEach((guide) => updated.set(guide.id, guide));

  for (const tier of TIER_IDS) {
    nextByTier[tier].forEach((guide, index) => {
      const current = updated.get(guide.id);
      if (current) updated.set(guide.id, { ...current, tier, sort_order: index });
    });
  }

  return Array.from(updated.values());
}
