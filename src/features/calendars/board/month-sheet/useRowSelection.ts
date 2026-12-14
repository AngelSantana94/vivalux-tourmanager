import { useEffect, useMemo, useRef, useState } from "react";
import type { CalendarEvent } from "../../../../shared/domain/tours";

// ─── FILAS MARCADAS ─────────────────────────────────────────────────────────
// Casilla por fila; con Mayús se marca (o desmarca) todo el rango desde el
// último clic. Si una fila desaparece (filtro, borrado, otro mes) se descarta.
export function useRowSelection(
  rows: CalendarEvent[],
  rowIndex: Map<string, number>,
) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClicked = useRef<number | null>(null);

  useEffect(() => {
    setSelected((s) => {
      if (s.size === 0) return s;
      const ids = new Set(rows.map((r) => r.id));
      const next = new Set([...s].filter((id) => ids.has(id)));
      return next.size === s.size ? s : next;
    });
  }, [rows]);

  const selectedEvents = useMemo(
    () => rows.filter((r) => selected.has(r.id)),
    [rows, selected],
  );
  const allSelected = rows.length > 0 && selectedEvents.length === rows.length;
  const someSelected = selectedEvents.length > 0 && !allSelected;

  function toggleRow(id: string, shift: boolean) {
    const idx = rowIndex.get(id) ?? 0;
    const last = lastClicked.current; // se lee ya: el updater se ejecuta más tarde
    setSelected((s) => {
      const n = new Set(s);
      if (shift && last !== null) {
        const [a, b] = [last, idx].sort((x, y) => x - y);
        const on = !s.has(id);
        for (let i = a; i <= b; i++) {
          if (on) n.add(rows[i].id);
          else n.delete(rows[i].id);
        }
      } else if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    lastClicked.current = idx;
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
    lastClicked.current = null;
  }

  // Desmarca todo (conserva el punto de partida del rango con Mayús).
  function clear() {
    setSelected(new Set());
  }

  // Desmarca todo y olvida el punto de partida (al cambiar de mes).
  function reset() {
    setSelected(new Set());
    lastClicked.current = null;
  }

  return {
    selected,
    selectedEvents,
    allSelected,
    someSelected,
    toggleRow,
    toggleAll,
    clear,
    reset,
  };
}
