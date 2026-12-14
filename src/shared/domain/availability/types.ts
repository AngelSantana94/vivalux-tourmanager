export type AvailabilityStatus = "available" | "blocked";
export type AvailabilityShift = "AM" | "PM" | "FULL";

export interface GuideAvailability {
  status: AvailabilityStatus;
  shift: AvailabilityShift;
}

// Disponibilidad de un guía en un día concreto (panel del calendario).
export interface DayGuideAvailability {
  guide: { id: string; name: string };
  status: AvailabilityStatus;
  shift: AvailabilityShift;
}
