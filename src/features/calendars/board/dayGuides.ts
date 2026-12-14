import type { CalendarEvent } from "../../../shared/domain/tours";
import type { DayGuideAvailability, AvailabilityShift } from "../../../shared/domain/availability";
import { PERIOD_ORDER } from "./day/constants";
import { periodOf } from "./day/helpers";
import type { Period } from "./day/types";
import type { GuideCardStatus } from "./GuideCard";

// Lógica del panel lateral de guías (quién está asignado, quién sigue libre),
// sin React: el hook `useDayGuides` la usa y la vista solo pinta.

// FULLDAY = día completo: ocupa AM y PM a la vez.
export type Half = "AM" | "PM";

export interface GuideLite {
  id: string;
  name: string;
}

export interface GuideAssignment {
  guideId: string;
  status: GuideCardStatus;
}

export interface AssignedGuide {
  guide: GuideLite;
  role: string;
  assignment: GuideAssignment | null;
}

export interface TourGroup {
  event: CalendarEvent;
  guides: AssignedGuide[];
}

export const ROLES = [
  {
    key: "guideLead",
    label: "Guía lead",
    assignmentSlot: "guide_lead_id",
  },
  {
    key: "backup1",
    label: "Back-up 1",
    assignmentSlot: "backup_1_id",
  },
  {
    key: "backup2",
    label: "Back-up 2",
    assignmentSlot: "backup_2_id",
  },
] as const;

export const SHIFT_LABEL: Record<AvailabilityShift, string> = {
  FULL: "Disponible",
  AM: "Disponible AM",
  PM: "Disponible PM",
};

export function formatDay(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);

  return new Date(y, m - 1, d).toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function getAssignment(
  event: CalendarEvent,
  slot: "guide_lead_id" | "backup_1_id" | "backup_2_id",
): GuideAssignment | null {
  const assignments =
    (event.meta?.assignments as
      | Partial<
          Record<
            "guide_lead_id" | "backup_1_id" | "backup_2_id",
            GuideAssignment
          >
        >
      | undefined) ?? {};

  const assignment = assignments[slot];

  if (!assignment) {
    return null;
  }

  return assignment;
}

// Guías asignados, agrupados por franja y por tour.
export function groupGuidesByPeriod(
  dayEvents: CalendarEvent[],
): Record<Period, TourGroup[]> {
  const out: Record<Period, TourGroup[]> = {
    FULLDAY: [],
    AM: [],
    PM: [],
    NT: [],
  };

  for (const event of dayEvents) {
    const guides: AssignedGuide[] = [];

    for (const { key, label, assignmentSlot } of ROLES) {
      const g = event.meta?.[key] as GuideLite | null | undefined;

      if (!g) {
        continue;
      }

      guides.push({
        guide: {
          id: g.id,
          name: g.name,
        },
        role: label,
        assignment: getAssignment(event, assignmentSlot),
      });
    }

    if (guides.length) {
      out[periodOf(event)].push({
        event,
        guides,
      });
    }
  }

  for (const p of PERIOD_ORDER) {
    out[p].sort((a, b) => a.event.time.localeCompare(b.event.time));
  }

  return out;
}

export const countGuides = (list: TourGroup[]) =>
  list.reduce((sum, tour) => sum + tour.guides.length, 0);

// Qué mitades del día tiene ya cubiertas cada guía.
// Un tour FULLDAY ocupa AM y PM a la vez. Un tour NT no ocupa ni AM ni PM.
export function coveredHalves(
  groups: Record<Period, TourGroup[]>,
): Map<string, Set<Half>> {
  const map = new Map<string, Set<Half>>();

  const cover = (tours: TourGroup[], halves: readonly Half[]) => {
    for (const tour of tours) {
      for (const { guide } of tour.guides) {
        const set = map.get(guide.id) ?? new Set<Half>();

        halves.forEach((h) => set.add(h));
        map.set(guide.id, set);
      }
    }
  };

  cover(groups.FULLDAY, ["AM", "PM"]);
  cover(groups.AM, ["AM"]);
  cover(groups.PM, ["PM"]);

  return map;
}

// Guías disponibles: los que tienen alguna mitad del día libre.
export function availableGuideCards(
  availability: DayGuideAvailability[],
  covered: Map<string, Set<Half>>,
): { guide: GuideLite; label: string }[] {
  const out: {
    guide: GuideLite;
    label: string;
  }[] = [];

  for (const row of availability) {
    if (row.status !== "available") {
      continue;
    }

    const base: Half[] = row.shift === "FULL" ? ["AM", "PM"] : [row.shift];

    const taken = covered.get(row.guide.id);

    const remaining = base.filter((h) => !taken?.has(h));

    if (remaining.length === 0) {
      continue;
    }

    out.push({
      guide: row.guide,
      label:
        remaining.length === 2 ? "Disponible" : `Disponible ${remaining[0]}`,
    });
  }

  return out;
}

export function indexAvailability(
  availability: DayGuideAvailability[],
): Map<string, DayGuideAvailability> {
  const map = new Map<string, DayGuideAvailability>();

  for (const row of availability) {
    map.set(row.guide.id, row);
  }

  return map;
}

// Etiqueta de disponibilidad de un guía ya asignado.
export function assignedLabel(
  guideId: string,
  loading: boolean,
  byGuide: Map<string, DayGuideAvailability>,
): string {
  if (loading) {
    return "…";
  }

  const row = byGuide.get(guideId);

  if (!row) {
    return "Sin disponibilidad marcada";
  }

  if (row.status === "blocked") {
    return "Bloqueado";
  }

  return SHIFT_LABEL[row.shift];
}
