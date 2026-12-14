import {
  TOUR_PERIODS,
  periodLabel,
  type TourPeriod,
} from "../../../shared/domain/tours";

// AM / PM / NT / FULLDAY (la lista y las etiquetas viven en shared/domain/tours).
export const PERIODS: { value: TourPeriod; label: string }[] = TOUR_PERIODS.map(
  (p) => ({ value: p, label: periodLabel(p) }),
);

// Estados que la coordinadora puede elegir a mano.
// ★ ADMIN — "Finalizado" ahora está en la lista: el botón de finalizar de los
// guías sigue exigiendo pax y voucher, pero la coordinadora puede forzarlo
// desde aquí (guía sin conexión, móvil perdido, etc.). El trigger
// tours_sync_completed_at de la BD mantiene completed_at coherente con el
// estado, tanto al finalizar como al reabrir.
export const STATUS_OPTIONS: string[] = [
  "Pendiente",
  "Confirmado",
  "Cancelado",
  "Finalizado",
];

// Misma asignación oficial que BoardWeek: cada provider_id tiene un color fijo.
const PROVIDER_ORDER: string[] = [
  "be3caa85-f4f2-4d3f-b089-bc4de92dbea4", // el más frecuente (564 tours)
  "4b751fd2-9c8a-483c-9eaf-db9d6d60549b", // 13 tours
  "f10434fa-147d-4a4f-9b19-1aff4cddc2bc", // 3 tours
];

const PROVIDER_COLORS = ["#4F46E5", "#EAB308", "#A78BFA"];

export function getProviderColor(providerId?: string | null): string {
  if (!providerId) return "#334155";

  const providerIndex = PROVIDER_ORDER.indexOf(providerId);
  return providerIndex >= 0 ? PROVIDER_COLORS[providerIndex] : "#334155";
}
