import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchAvailabilityForRange,
  fetchGuideIdForCurrentUser,
  fetchNotesForRange,
  type GuideAvailability,
} from "../../shared/domain/availability";
import { toISODate } from "../../shared/utils/date";
import { useMonthNav } from "./useMonthNav";

// Estado de la pantalla de disponibilidad: guía actual, datos del mes
// visible (disponibilidad + notas) y totales.
export function useGuideAvailability() {
  const [guideId, setGuideId] = useState<string | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(true);

  const nav = useMonthNav();
  const { viewYear, viewMonth } = nav;

  const [availability, setAvailability] = useState<
    Record<string, GuideAvailability>
  >({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const id = await fetchGuideIdForCurrentUser();
      setGuideId(id);
      setLoadingGuide(false);
    })();
  }, []);

  const loadMonth = useCallback(async () => {
    if (!guideId) return;
    setLoading(true);
    const start = toISODate(new Date(viewYear, viewMonth, 1));
    const end = toISODate(new Date(viewYear, viewMonth + 1, 0));

    // Si fallan las notas, la disponibilidad se sigue mostrando igual.
    const [map, noteMap] = await Promise.all([
      fetchAvailabilityForRange(guideId, start, end),
      fetchNotesForRange(guideId, start, end).catch(
        () => ({}) as Record<string, string>,
      ),
    ]);

    setAvailability(map);
    setNotes(noteMap);
    setLoading(false);
  }, [guideId, viewYear, viewMonth]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  // Totales del mes cargado
  const stats = useMemo(() => {
    let availableCount = 0;
    let blockedCount = 0;

    Object.values(availability).forEach(({ status }) => {
      if (status === "available") availableCount++;
      if (status === "blocked") blockedCount++;
    });

    return { availableCount, blockedCount };
  }, [availability]);

  // Notas del mes, ordenadas por fecha
  const noteList = useMemo(
    () => Object.entries(notes).sort(([a], [b]) => a.localeCompare(b)),
    [notes],
  );

  return {
    guideId,
    loadingGuide,
    loading,
    availability,
    notes,
    noteList,
    stats,
    loadMonth,
    ...nav,
  };
}
