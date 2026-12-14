import type {
  CalendarEvent,
  SlotMetaKey,
} from "../../shared/domain/tours";
import { SLOTS } from "./constants";
import type { Agenda, GuideState } from "./types";

// Reglas de la agenda: quién está en un tour, quién está libre en una franja.
// Son las mismas que usa EventBody al asignar guías.

export function dayOf(e: CalendarEvent): string {
  return String(e.date).slice(0, 10);
}

export function slotGuide(
  event: CalendarEvent,
  metaKey: (typeof SLOTS)[number]["metaKey"],
): { id: string; name: string } | null {
  const g = event.meta?.[metaKey as SlotMetaKey];
  return g?.id ? { id: g.id, name: g.name ?? "" } : null;
}

export function guidesInEvent(event: CalendarEvent): Set<string> {
  const ids = new Set<string>();
  for (const s of SLOTS) {
    const g = slotGuide(event, s.metaKey);
    if (g) ids.add(g.id);
  }
  return ids;
}

export function eventPeriod(event: CalendarEvent): string {
  return event.meta?.period ?? "NT";
}

export function isFinalized(event: CalendarEvent): boolean {
  return event.meta?.status === "Finalizado";
}

// Guías ya ocupados en OTROS tours de la misma fecha y franja (igual que EventBody).
export function busyGuideIds(
  events: CalendarEvent[],
  day: string,
  period: string,
  excludeId?: string,
): Set<string> {
  const ids = new Set<string>();
  for (const e of events) {
    if (e.id === excludeId) continue;
    if (dayOf(e) !== day || eventPeriod(e) !== period) continue;
    if (e.meta?.status === "Cancelado") continue;
    guidesInEvent(e).forEach((id) => ids.add(id));
  }
  return ids;
}

export function marksAvailableFor(
  mark: { shift: string; status: string } | undefined,
  period: string,
): boolean {
  if (!mark || mark.status === "blocked") return false;
  if (period === "NT" || mark.shift === "FULL") return true;
  return mark.shift === period;
}

export function guideStateFor(
  agenda: Agenda,
  guideId: string,
  event: CalendarEvent,
): GuideState {
  if (guidesInEvent(event).has(guideId)) return "inTour";
  const day = dayOf(event);
  const period = eventPeriod(event);
  const mark = agenda.avail.get(day)?.get(guideId);
  if (mark?.status === "blocked") return "blocked";
  if (!marksAvailableFor(mark, period)) return "unmarked";
  if (busyGuideIds(agenda.events, day, period, event.id).has(guideId))
    return "busy";
  return "free";
}
