import { useEffect, useMemo, useState } from "react";
import {
  fetchGuidesAvailabilityForDate,
  type DayGuideAvailability,
} from "../../../shared/domain/availability";
import type { CalendarEvent } from "../../../shared/domain/tours";
import useGuideAvatars from "../../../shared/hooks/useGuideAvatars";
import { PERIOD_ORDER } from "./day/constants";
import {
  availableGuideCards,
  coveredHalves,
  groupGuidesByPeriod,
  indexAvailability,
} from "./dayGuides";

// Datos del panel de guías de un día: disponibilidad (se pide a la BD), tours
// del día con sus guías, y los guías que siguen libres.
export function useDayGuides(selectedDate: string, events: CalendarEvent[]) {
  const [availability, setAvailability] = useState<DayGuideAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ── Disponibilidad del día ─────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError(null);
    setAvailability([]);

    fetchGuidesAvailabilityForDate(selectedDate)
      .then((rows) => {
        if (!cancelled) {
          setAvailability(rows);
        }
      })
      .catch((err) => {
        console.error("Error cargando disponibilidad de guías:", err);

        if (!cancelled) {
          setError("No se pudo cargar la disponibilidad.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  // ── Tours del día ──────────────────────────────────────────────────────
  // Los cancelados no ocupan guías.

  const dayEvents = useMemo(
    () =>
      events.filter(
        (e) => e.date === selectedDate && e.meta?.status !== "Cancelado",
      ),
    [events, selectedDate],
  );

  const groups = useMemo(() => groupGuidesByPeriod(dayEvents), [dayEvents]);

  const covered = useMemo(() => coveredHalves(groups), [groups]);

  const availableCards = useMemo(
    () => availableGuideCards(availability, covered),
    [availability, covered],
  );

  const availabilityByGuide = useMemo(
    () => indexAvailability(availability),
    [availability],
  );

  // IDs de todos los guías visibles (disponibles + asignados) para traer sus fotos
  const guideIds = useMemo(() => {
    const ids = new Set<string>();

    availability.forEach((row) => ids.add(row.guide.id));

    PERIOD_ORDER.forEach((p) => {
      groups[p].forEach((tour) =>
        tour.guides.forEach(({ guide }) => ids.add(guide.id)),
      );
    });

    return Array.from(ids);
  }, [availability, groups]);

  const avatars = useGuideAvatars(guideIds);

  return {
    loading,
    error,
    groups,
    availableCards,
    availabilityByGuide,
    avatars,
  };
}
