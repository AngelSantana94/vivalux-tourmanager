import type { BillingTour } from "../../../shared/domain/billing";
import type { Sums } from "./types";

export const emptySums = (): Sums => ({
  tours: 0,
  total: 0,
  guide: 0,
  commission: null,
  collected: null,
  pending: null,
});

export const addNullable = (
  a: number | null,
  b: number | null,
): number | null => (b === null ? a : (a ?? 0) + b);

export function addTo(target: Sums, add: Sums) {
  target.tours += add.tours;
  target.total += add.total;
  target.guide += add.guide;
  target.commission = addNullable(target.commission, add.commission);
  target.collected = addNullable(target.collected, add.collected);
  target.pending = addNullable(target.pending, add.pending);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function guideNameOf(tour: BillingTour, guideId: string): string | null {
  if (tour.leadId === guideId) return tour.leadName;
  return tour.backups.find((b) => b.id === guideId)?.name ?? null;
}
