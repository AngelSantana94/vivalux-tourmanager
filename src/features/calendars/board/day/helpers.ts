import {
  normalizePeriod,
  type CalendarEvent,
  type GuideRef,
  type SlotAssignment,
} from "../../../../shared/domain/tours";
import type { GuideEntry, Period } from "./types";

export function periodOf(e: CalendarEvent): Period {
  return normalizePeriod(e.meta?.period as string | undefined);
}

export function guideEntries(event: CalendarEvent): GuideEntry[] {
  const m = (event.meta ?? {}) as Record<string, unknown>;
  const assignments = (m.assignments ?? {}) as Partial<
    Record<string, SlotAssignment>
  >;
  const slots: { key: string; slot: string; backup: number | null }[] = [
    { key: "guideLead", slot: "guide_lead_id", backup: null },
    { key: "backup1", slot: "backup_1_id", backup: 1 },
    { key: "backup2", slot: "backup_2_id", backup: 2 },
    { key: "backup3", slot: "backup_3_id", backup: 3 },
  ];
  const out: GuideEntry[] = [];
  for (const s of slots) {
    const guide = m[s.key] as GuideRef | null | undefined;
    if (guide) {
      out.push({
        key: s.key,
        guide,
        assignment: assignments[s.slot],
        backup: s.backup,
      });
    }
  }
  return out;
}
