import { useEffect, useMemo, useState } from "react";
import {
  fetchNotesForRange,
  saveDayNotes,
} from "../../../shared/domain/availability";
import { pad } from "../../../shared/utils/date";
import { getCalendarDays, toDateString } from "./calendar.utils";

// Notas del guía por día (mismo rango de 42 días que los tours).
export function useGuideNotes(
  guideId: string,
  year: number,
  month: number,
  onError: (message: string) => void,
) {
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const days = getCalendarDays(year, month);
    fetchNotesForRange(guideId, toDateString(days[0]), toDateString(days[41]))
      .then((m) => {
        if (!cancelled) setNotes(m);
      })
      .catch(() => {
        if (!cancelled) setNotes({});
      });
    return () => {
      cancelled = true;
    };
  }, [guideId, year, month]);

  // Notas del mes que se está viendo, por fecha.
  const monthNotes = useMemo(() => {
    const prefix = `${year}-${pad(month + 1)}`;
    return Object.entries(notes)
      .filter(([iso]) => iso.startsWith(prefix))
      .sort(([a], [b]) => a.localeCompare(b));
  }, [notes, year, month]);

  // Guarda (o borra, si el texto va vacío) la nota de un día. Nunca lanza.
  async function saveNote(date: string, text: string) {
    try {
      await saveDayNotes(guideId, { [date]: text });
      const clean = text.trim();
      setNotes((current) => {
        const next = { ...current };
        if (clean) next[date] = clean;
        else delete next[date];
        return next;
      });
    } catch (err) {
      console.error("Error guardando nota:", err);
      onError(
        err instanceof Error ? err.message : "No se pudo guardar la nota.",
      );
    }
  }

  return { notes, setNotes, monthNotes, saveNote };
}
