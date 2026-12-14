import type { SlotOverrides } from "../../../shared/domain/billing";

// ─── TOUR PRINCIPAL ELEGIDO A MANO ────────────────────────────────────────────
// PROVISIONAL: se guarda solo en este navegador (localStorage). Cuando haya
// tabla en la base de datos (guide_id, date, period, tour_id), solo cambian
// estas dos funciones.
const overridesKey = (guideId: string, month: string) =>
  `billing-slot-overrides:${guideId}:${month}`;

export function loadOverrides(guideId: string, month: string): SlotOverrides {
  try {
    const raw = localStorage.getItem(overridesKey(guideId, month));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveOverrides(
  guideId: string,
  month: string,
  value: SlotOverrides,
) {
  try {
    localStorage.setItem(overridesKey(guideId, month), JSON.stringify(value));
  } catch {
    // Sin almacenamiento disponible: el cambio vale solo para esta sesión.
  }
}
