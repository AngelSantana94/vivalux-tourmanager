import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { CalendarEvent, GuideSlot } from "../../../../shared/domain/tours";
import { COLUMNS } from "./columns";
import type {
  Column,
  EditingCell,
  ElRef,
  GridCell,
  Move,
  PickerState,
} from "./types";

// ─── REJILLA: CELDA ACTIVA, EDICIÓN Y TECLADO ───────────────────────────────
// · `active`  → la celda marcada (se mueve con las flechas).
// · `editing` → la celda con su editor abierto.
// · `picker`  → el selector de guías (para las celdas de guía).
// Solo el admin edita; los demás solo se mueven por la hoja.
export function useSheetEditing({
  isAdmin,
  rows,
  rowIndex,
  visibleCols,
  findEvent,
  containerRef,
  selectedCount,
  clearSelection,
  toggleRow,
  saveCell,
  run,
  onAssignGuide,
  onUnassignGuide,
}: {
  isAdmin: boolean;
  rows: CalendarEvent[];
  rowIndex: Map<string, number>;
  visibleCols: Column[];
  findEvent: (id: string) => CalendarEvent | undefined;
  containerRef: ElRef<HTMLDivElement>;
  selectedCount: number;
  clearSelection: () => void;
  toggleRow: (id: string, shift: boolean) => void;
  saveCell: (ev: CalendarEvent, col: Column, raw: string) => void;
  run: (
    ev: CalendarEvent,
    colKey: string,
    job: () => Promise<void>,
  ) => Promise<void>;
  onAssignGuide: (
    tourId: string,
    guideId: string,
    slot: GuideSlot,
  ) => Promise<void>;
  onUnassignGuide: (tourId: string, slot: GuideSlot) => Promise<void>;
}) {
  const [active, setActive] = useState<GridCell | null>(null);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [picker, setPicker] = useState<PickerState | null>(null);

  const focusGrid = () => containerRef.current?.focus({ preventScroll: true });

  // Al cambiar de mes se vuelve al principio, sin celda activa ni editor.
  const resetGrid = () => {
    setActive(null);
    setEditing(null);
  };

  // Mantener visible la celda activa.
  useEffect(() => {
    if (!active) return;
    containerRef.current
      ?.querySelector(`[data-cell="${active.id}:${active.k}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active, containerRef]);

  // Si se oculta la columna activa, la selección de celda vuelve a la fecha.
  useEffect(() => {
    if (active && !visibleCols.some((c) => c.key === active.k)) {
      setActive({ id: active.id, k: "date" });
      setEditing(null);
    }
  }, [visibleCols, active]);

  // ── Navegación ──
  const moveTo = useCallback(
    (dr: number, dc: number, from?: GridCell | null) => {
      const cur = from ?? active;
      if (!cur || rows.length === 0) return;
      const r = rowIndex.get(cur.id) ?? 0;
      const c = Math.max(
        0,
        visibleCols.findIndex((x) => x.key === cur.k),
      );
      const nr = Math.min(Math.max(r + dr, 0), rows.length - 1);
      const nc = Math.min(Math.max(c + dc, 0), visibleCols.length - 1);
      setActive({ id: rows[nr].id, k: visibleCols[nc].key });
    },
    [active, rows, rowIndex, visibleCols],
  );

  // ── Empezar a editar ──
  function startEdit(
    id: string,
    k: string,
    initial?: string,
    cell?: Element | null,
  ) {
    if (!isAdmin) return;
    const col = COLUMNS.find((c) => c.key === k);
    const ev = findEvent(id);
    if (!col || !ev || col.kind === "readonly") return;
    if (col.editable && !col.editable(ev)) return;
    if (col.kind === "guide" && col.slot) {
      const el =
        cell ?? containerRef.current?.querySelector(`[data-cell="${id}:${k}"]`);
      if (el)
        setPicker({ id, slot: col.slot, anchor: el.getBoundingClientRect() });
      return;
    }
    setEditing({ id, k, initial });
  }

  // ── Teclado sobre la rejilla ──
  function onGridKey(e: ReactKeyboardEvent) {
    if (e.target !== e.currentTarget || editing || picker) return;
    if (rows.length === 0) return;

    if (!active) {
      if (
        [
          "ArrowDown",
          "ArrowUp",
          "ArrowLeft",
          "ArrowRight",
          "Enter",
          "Tab",
        ].includes(e.key)
      ) {
        e.preventDefault();
        setActive({ id: rows[0].id, k: visibleCols[0].key });
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        return moveTo(1, 0);
      case "ArrowUp":
        e.preventDefault();
        return moveTo(-1, 0);
      case "ArrowRight":
        e.preventDefault();
        return moveTo(0, 1);
      case "ArrowLeft":
        e.preventDefault();
        return moveTo(0, -1);
      case "Tab":
        e.preventDefault();
        return moveTo(0, e.shiftKey ? -1 : 1);
      case "Enter":
      case "F2":
        e.preventDefault();
        return startEdit(active.id, active.k);
      case "Escape":
        if (selectedCount > 0) {
          e.preventDefault();
          clearSelection();
        }
        return;
      case " ":
        if (isAdmin) {
          e.preventDefault();
          toggleRow(active.id, e.shiftKey);
        }
        return;
      default:
        // Escribir directamente en una celda de texto la empieza a editar.
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const kind = COLUMNS.find((c) => c.key === active.k)?.kind;
          if (kind === "text" || kind === "number") {
            e.preventDefault();
            startEdit(active.id, active.k, e.key);
          }
        }
    }
  }

  // ── Terminar de editar ──
  function commitEditor(
    ev: CalendarEvent,
    col: Column,
    raw: string,
    move: Move,
  ) {
    const cur = editing;
    setEditing(null);
    saveCell(ev, col, raw);
    if (cur && move === "down") moveTo(1, 0, cur);
    else if (cur && move === "right") moveTo(0, 1, cur);
    else if (cur && move === "left") moveTo(0, -1, cur);
    focusGrid();
  }

  function cancelEdit() {
    setEditing(null);
    focusGrid();
  }

  // ── Selector de guía ──
  const pickerEvent = picker ? findEvent(picker.id) : null;

  function closePicker() {
    setPicker(null);
    focusGrid();
  }

  function pickGuide(guideId: string) {
    if (!picker || !pickerEvent) return;
    const { slot } = picker;
    closePicker();
    void run(pickerEvent, slot, () =>
      onAssignGuide(pickerEvent.id, guideId, slot),
    );
  }

  function clearGuide() {
    if (!picker || !pickerEvent) return;
    const { slot } = picker;
    closePicker();
    void run(pickerEvent, slot, () => onUnassignGuide(pickerEvent.id, slot));
  }

  return {
    active,
    setActive,
    editing,
    picker,
    pickerEvent,
    focusGrid,
    resetGrid,
    startEdit,
    onGridKey,
    commitEditor,
    cancelEdit,
    closePicker,
    pickGuide,
    clearGuide,
  };
}
