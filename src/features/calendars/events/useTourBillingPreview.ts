import { useEffect, useMemo, useState } from "react";
import {
  buildMonthBilling,
  fetchDayBillingTours,
  fetchRateEntries,
  getRateEntries,
  setOperatorRates,
  type BillingTour,
  type GuideLine,
} from "../../../shared/domain/billing";

// ─── HOOK: facturación del día, calculada con las MISMAS reglas que Facturación ─
// Se llama UNA vez en EventBody (admin, o guía asignado al tour) y se reparte a
// cada fila de guía. Con un guía, la RLS de `tours` solo le devuelve sus tours.
export interface TourBillingPreview {
  tour: BillingTour | null;
  lines: GuideLine[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useTourBillingPreview(
  tourId: string,
  date: string,
  enabled: boolean,
  refreshKey: string,
): TourBillingPreview {
  const [tours, setTours] = useState<BillingTour[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadN, setReloadN] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setError(null);

    (async () => {
      try {
        // Las tarifas las carga BillingView; si el usuario llega directo a la
        // ficha del tour, aún no están.
        if (getRateEntries().length === 0) {
          setOperatorRates(await fetchRateEntries());
        }
        const result = await fetchDayBillingTours(date);
        if (!cancelled) setTours(result);
      } catch (err) {
        console.error("Error cargando la facturación del tour:", err);
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo cargar la facturación.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, date, tourId, refreshKey, reloadN]);

  const model = useMemo(
    () => (tours ? buildMonthBilling(tours) : null),
    [tours],
  );

  const tour = model?.tourById.get(tourId) ?? null;
  const lines = useMemo(
    () => model?.lines.filter((l) => l.tourId === tourId) ?? [],
    [model, tourId],
  );

  return {
    tour,
    lines,
    loading: enabled && !tour && !error,
    error,
    reload: () => setReloadN((n) => n + 1),
  };
}
