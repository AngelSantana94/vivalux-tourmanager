import type { GuideSlot } from "../../../../shared/domain/tours";

// Guías que se pueden elegir en un puesto:
//  · solo los que dieron disponibilidad para ese día/franja;
//  · el que ya está en el puesto se conserva;
//  · ninguno que ya esté en otro puesto de este tour;
//  · lead en otro tour de la franja: no puede ir en ningún puesto de este;
//  · back-up en otro tour de la franja: no puede ser lead aquí, pero sí
//    back-up (un solo back-up puede cubrir los sobrantes de varios tours).
export function guidesForSlot<G extends { id: string }>({
  slot,
  slotGuides,
  guides,
  availableIds,
  leadElsewhere,
  backupElsewhere,
}: {
  slot: GuideSlot;
  slotGuides: Record<GuideSlot, { id: string } | null>;
  guides: G[];
  availableIds: Set<string>;
  leadElsewhere: Set<string>;
  backupElsewhere: Set<string>;
}): G[] {
  const currentId = slotGuides[slot]?.id ?? null;
  const isLeadSlot = slot === "guide_lead_id";

  const inThisTour = new Set<string>();
  for (const s of Object.keys(slotGuides) as GuideSlot[]) {
    const id = slotGuides[s]?.id;
    if (s !== slot && id) inThisTour.add(id);
  }

  return guides.filter((guide) => {
    if (!availableIds.has(guide.id)) return false;
    if (guide.id === currentId) return true;
    if (inThisTour.has(guide.id)) return false;
    if (leadElsewhere.has(guide.id)) return false;
    if (isLeadSlot && backupElsewhere.has(guide.id)) return false;
    return true;
  });
}
