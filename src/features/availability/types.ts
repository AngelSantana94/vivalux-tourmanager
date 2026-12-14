import type { AvailabilityStatus } from "../../shared/domain/availability";

// "available" | "blocked" | "note"
export type PickerMode = AvailabilityStatus | "note";
