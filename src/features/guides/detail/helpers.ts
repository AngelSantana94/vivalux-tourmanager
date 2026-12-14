import type { GuideAvailability } from "../../../shared/domain/availability";

export function formatPhoneForWhatsApp(phone: string | null): string | null {
  if (!phone) return null;

  const cleaned = phone.replace(/[^\d+]/g, "");
  if (!cleaned) return null;

  return cleaned.startsWith("+") ? cleaned : `32${cleaned.replace(/^0+/, "")}`;
}

export function availabilityLabel(
  availability: GuideAvailability | undefined,
): string {
  if (!availability) return "Sin marcar";
  if (availability.status === "blocked") return "Bloqueado";
  if (availability.shift === "FULL") return "Disponible todo el día";
  if (availability.shift === "AM") return "Disponible mañana";
  return "Disponible tarde";
}

export const splitList = (value: string): string[] =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export function computeAvailabilityStats(
  availability: Record<string, GuideAvailability>,
) {
  let available = 0;
  let blocked = 0;
  let full = 0;

  Object.values(availability).forEach((item) => {
    if (item.status === "blocked") {
      blocked++;
      return;
    }
    available++;
    if (item.shift === "FULL") full++;
  });

  return { available, blocked, full };
}
