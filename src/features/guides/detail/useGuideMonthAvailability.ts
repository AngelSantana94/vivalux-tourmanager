import { useCallback, useEffect, useState } from "react";
import {
  fetchAvailabilityForRange,
  type GuideAvailability,
} from "../../../shared/domain/availability";
import { getMonthRange } from "./calendar.utils";

export function useGuideMonthAvailability(
  guideId: string,
  year: number,
  month: number,
) {
  const [availability, setAvailability] = useState<
    Record<string, GuideAvailability>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    const { from, to } = getMonthRange(year, month);

    try {
      setAvailability(await fetchAvailabilityForRange(guideId, from, to));
    } catch (err) {
      console.error("Error cargando disponibilidad:", err);
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo cargar la disponibilidad.",
      );
    } finally {
      setLoading(false);
    }
  }, [guideId, year, month]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { availability, loading, error, reload };
}
