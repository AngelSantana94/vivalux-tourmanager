import { useEffect, useRef } from "react";
import { useAuth } from "../../../auth";
import { getTodayStr } from "../../../../shared/utils/date";
import { HEADER_H, SELECT_W } from "./constants";
import { monthTitle } from "./helpers";
import { useHiddenColumns } from "./useHiddenColumns";
import { useHorizontalScrollbar } from "./useHorizontalScrollbar";
import { useMonthRows } from "./useMonthRows";
import { useRowSelection } from "./useRowSelection";
import { useSheetActions } from "./useSheetActions";
import { useSheetEditing } from "./useSheetEditing";
import { useSheetFeedback } from "./useSheetFeedback";
import type { MonthSheetProps } from "./types";

// ─── ESTADO DE LA HOJA DEL MES ──────────────────────────────────────────────
// Une las piezas (datos, columnas, selección, guardado, acciones, rejilla y
// scroll) y reparte el resultado a los componentes. La lógica de cada pieza
// vive en su hook; aquí solo se conectan entre sí.
export function useMonthSheet({
  selectedDate,
  events,
  allEvents,
  onUpdate,
  onAssignGuide,
  onUnassignGuide,
  onChanged,
}: MonthSheetProps) {
  const { isAdmin } = useAuth();
  const monthKey = selectedDate.slice(0, 7);
  const today = getTodayStr();
  const containerRef = useRef<HTMLDivElement>(null);

  const columns = useHiddenColumns();
  const data = useMonthRows(events, allEvents, monthKey);
  const selection = useRowSelection(data.rows, data.rowIndex);
  const feedback = useSheetFeedback();
  const actions = useSheetActions({
    selectedEvents: selection.selectedEvents,
    clearSelection: selection.clear,
    setToast: feedback.setToast,
    run: feedback.run,
    onUpdate,
    onChanged,
  });
  const grid = useSheetEditing({
    isAdmin,
    rows: data.rows,
    rowIndex: data.rowIndex,
    visibleCols: columns.visibleCols,
    findEvent: data.findEvent,
    containerRef,
    selectedCount: selection.selectedEvents.length,
    clearSelection: selection.clear,
    toggleRow: selection.toggleRow,
    saveCell: actions.saveCell,
    run: feedback.run,
    onAssignGuide,
    onUnassignGuide,
  });
  const scroll = useHorizontalScrollbar(containerRef, [
    data.rows.length,
    columns.visibleCols.length,
    isAdmin ? SELECT_W : 0,
  ]);

  // ── Al abrir un mes: ir al día de hoy (si está en el mes) ──
  const hasData = data.monthEvents.length > 0;
  useEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    const el = box.querySelector(`[data-day="${today}"]`);
    if (el) {
      box.scrollTop +=
        el.getBoundingClientRect().top -
        box.getBoundingClientRect().top -
        HEADER_H;
    } else box.scrollTo({ top: 0 });
    grid.resetGrid();
    selection.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey, hasData]);

  const title = monthTitle(monthKey);

  return {
    isAdmin,
    containerRef,
    columns,
    data,
    selection,
    feedback,
    actions,
    grid,
    scroll,
    emptyText:
      data.monthEvents.length === 0
        ? `No hay tours en ${title}`
        : "Ningún tour coincide con los filtros",
    // Tour del modal de edición (puede haber desaparecido si se borró).
    editTour: actions.editTourId ? data.findEvent(actions.editTourId) : null,
  };
}
