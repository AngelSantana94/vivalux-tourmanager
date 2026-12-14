import { useEffect, useState } from "react";
import {
  fetchAvailableGuideIdsForDate,
  normalizePeriod,
  type CalendarEvent,
} from "../../../../shared/domain/tours";
import { fetchGuidesBusyElsewhere } from "../../services/eventBody.adapter";

// Quién puede ir a este tour (solo la coordinadora asigna guías, así que solo
// ella lo necesita):
//  · availableGuideIds: los que dieron disponibilidad para este día/franja.
//  · leadElsewhereIds / backupElsewhereIds: ya ocupados en OTROS tours de la
//    misma fecha y franja, separados por el puesto que ocupan allí.
export function useGuideAvailability(event: CalendarEvent, isAdmin: boolean) {
  const [availableGuideIds, setAvailableGuideIds] = useState<Set<string>>(
    new Set(),
  );
  const [loading, setLoading] = useState(true);
  const [leadElsewhereIds, setLeadElsewhereIds] = useState<Set<string>>(
    new Set(),
  );
  const [backupElsewhereIds, setBackupElsewhereIds] = useState<Set<string>>(
    new Set(),
  );

  const rawPeriod = event.meta?.period;

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);

      try {
        const ids = await fetchAvailableGuideIdsForDate(
          event.date,
          normalizePeriod(rawPeriod),
        );
        if (!cancelled) setAvailableGuideIds(ids);
      } catch (error) {
        console.error("Error cargando disponibilidad de guías:", error);
        if (!cancelled) setAvailableGuideIds(new Set());
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [event.date, rawPeriod, isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;

    async function load() {
      try {
        const { leads, backups } = await fetchGuidesBusyElsewhere(
          event.date,
          normalizePeriod(rawPeriod),
          event.id,
        );
        if (cancelled) return;
        setLeadElsewhereIds(leads);
        setBackupElsewhereIds(backups);
      } catch (error) {
        if (cancelled) return;
        console.error("Error obteniendo guías ya asignados:", error);
        setLeadElsewhereIds(new Set());
        setBackupElsewhereIds(new Set());
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [event.date, event.id, rawPeriod, isAdmin]);

  return { availableGuideIds, loading, leadElsewhereIds, backupElsewhereIds };
}
