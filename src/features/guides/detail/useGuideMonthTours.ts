import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchGuideTours, type GuideCalendarTour } from "../services/guideTours.adapter";
import { getCalendarDays, toDateString } from "./calendar.utils";

export function useGuideMonthTours(
  guideId: string,
  year: number,
  month: number,
) {
  const [tours, setTours] = useState<GuideCalendarTour[]>([]);

  const reload = useCallback(async () => {
    // El grid muestra 42 días (incluye días de los meses vecinos): se piden todos.
    const days = getCalendarDays(year, month);
    try {
      setTours(
        await fetchGuideTours(
          guideId,
          toDateString(days[0]),
          toDateString(days[41]),
        ),
      );
    } catch (err) {
      console.error("Error cargando tours del guía:", err);
      setTours([]);
    }
  }, [guideId, year, month]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const toursByDate = useMemo(() => {
    const map: Record<string, GuideCalendarTour[]> = {};
    for (const t of tours) (map[t.date] ??= []).push(t);
    return map;
  }, [tours]);

  return { toursByDate, reload };
}
