import { useEffect, useMemo, useState } from "react";
import {
  fetchNotesForRange,
  saveDayNotes,
  setAvailabilityDays,
  type AvailabilityShift,
} from "../../../shared/domain/availability";
import { toISODate } from "../../../shared/utils/date";
import { useMonthNav } from "../useMonthNav";
import type { PickerMode } from "../types";

interface Options {
  guideId: string;
  mode: PickerMode;
  onClose: () => void;
  onSaved: () => void;
}

// Lógica del modal selector: días elegidos, turno, borrador de notas,
// animación de entrada/salida y guardado.
export function useAvailabilityPicker({
  guideId,
  mode,
  onClose,
  onSaved,
}: Options) {
  const [visible, setVisible] = useState(false);
  const todayISO = useMemo(() => toISODate(new Date()), []);

  const nav = useMonthNav();
  const { viewYear, viewMonth } = nav;

  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set());
  const [selectedShift, setSelectedShift] = useState<AvailabilityShift>("FULL");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  // ── Modo nota ──
  // serverNotes: lo que ya hay guardado (se va cargando mes a mes).
  // draft: días que el guía ha tocado en esta sesión; "" = borrar la nota.
  const isNote = mode === "note";
  const [serverNotes, setServerNotes] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [noteDate, setNoteDate] = useState<string | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Carga las notas del mes que se está viendo (solo en modo nota).
  useEffect(() => {
    if (!isNote) return;

    let cancelled = false;
    const from = toISODate(new Date(viewYear, viewMonth, 1));
    const to = toISODate(new Date(viewYear, viewMonth + 1, 0));

    fetchNotesForRange(guideId, from, to)
      .then((map) => {
        if (!cancelled) setServerNotes((prev) => ({ ...prev, ...map }));
      })
      .catch(() => {
        /* si falla, el calendario sigue usable sin las notas previas */
      });

    return () => {
      cancelled = true;
    };
  }, [isNote, guideId, viewYear, viewMonth]);

  // Nota efectiva de un día: el borrador manda sobre lo guardado.
  const noteOf = (iso: string): string =>
    iso in draft ? draft[iso] : (serverNotes[iso] ?? "");

  // Días cuya nota ha cambiado de verdad respecto a lo guardado.
  const changedDates = useMemo(
    () =>
      Object.keys(draft).filter(
        (d) => (draft[d] ?? "") !== (serverNotes[d] ?? ""),
      ),
    [draft, serverNotes],
  );

  function handleClose() {
    setVisible(false);
    setTimeout(onClose, 220);
  }

  function toggleDate(dateISO: string) {
    setSelectedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateISO)) next.delete(dateISO);
      else next.add(dateISO);
      return next;
    });
  }

  async function handleConfirm() {
    setSaveError(false);
    setSaving(true);

    try {
      if (mode === "note") {
        if (changedDates.length === 0) return;

        const changes: Record<string, string> = {};
        for (const d of changedDates) changes[d] = draft[d];

        await saveDayNotes(guideId, changes);
      } else {
        if (selectedDates.size === 0) return;

        await setAvailabilityDays(
          guideId,
          [...selectedDates],
          mode,
          selectedShift,
        );
      }

      onSaved();
      handleClose();
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  function saveNoteDraft(text: string) {
    if (!noteDate) return;
    setDraft((prev) => ({ ...prev, [noteDate]: text.trim() }));
    setNoteDate(null);
  }

  function deleteNoteDraft() {
    if (!noteDate) return;
    setDraft((prev) => ({ ...prev, [noteDate]: "" }));
    setNoteDate(null);
  }

  const isAvailable = mode === "available";

  const confirmDisabled =
    saving || (isNote ? changedDates.length === 0 : selectedDates.size === 0);

  return {
    ...nav,
    visible,
    todayISO,
    isNote,
    isAvailable,
    selectedDates,
    selectedShift,
    setSelectedShift,
    saving,
    saveError,
    noteDate,
    setNoteDate,
    noteOf,
    changedDates,
    confirmDisabled,
    handleClose,
    toggleDate,
    handleConfirm,
    saveNoteDraft,
    deleteNoteDraft,
  };
}
