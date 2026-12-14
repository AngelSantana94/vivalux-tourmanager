import { useMemo, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { EyeOff } from "lucide-react";
import type { CalendarEvent } from "../../../../shared/domain/tours";
import { HEADER_H, SELECT_W } from "./constants";
import MonthSheetRow from "./MonthSheetRow";
import type { useHiddenColumns } from "./useHiddenColumns";
import type { useHorizontalScrollbar } from "./useHorizontalScrollbar";
import type { useRowSelection } from "./useRowSelection";
import type { useSheetEditing } from "./useSheetEditing";
import type { useSheetFeedback } from "./useSheetFeedback";
import type { Ctx, ElRef } from "./types";

// ─── TABLA ──────────────────────────────────────────────────────────────────
// Cabeceras fijas (solo se desplaza el cuerpo) y, debajo, la barra de scroll
// horizontal propia. Las columnas marcadas `fixed` (Fecha y Tour) se quedan
// pegadas a la izquierda al desplazarse; este archivo calcula dónde.
export default function MonthSheetTable({
  containerRef,
  onKeyDown,
  isAdmin,
  rows,
  firstOfDay,
  emptyText,
  ctx,
  columns,
  selection,
  grid,
  feedback,
  scroll,
  onSelectEvent,
}: {
  containerRef: ElRef<HTMLDivElement>;
  onKeyDown: (e: ReactKeyboardEvent) => void;
  isAdmin: boolean;
  rows: CalendarEvent[];
  firstOfDay: Set<string>;
  emptyText: string;
  ctx: Ctx;
  columns: ReturnType<typeof useHiddenColumns>;
  selection: ReturnType<typeof useRowSelection>;
  grid: ReturnType<typeof useSheetEditing>;
  feedback: ReturnType<typeof useSheetFeedback>;
  scroll: ReturnType<typeof useHorizontalScrollbar>;
  onSelectEvent: (id: string) => void;
}) {
  const { visibleCols, hiddenAfter, showColumns } = columns;
  const selW = isAdmin ? SELECT_W : 0;

  // Posición "left" de las columnas fijas y ancho total de la tabla.
  const { lefts, stickyTotal, tableWidth } = useMemo(() => {
    const map = new Map<string, number>();
    let x = selW;
    let total = selW;
    for (const c of visibleCols) {
      if (c.fixed) {
        map.set(c.key, x);
        x += c.width;
      }
      total += c.width;
    }
    return { lefts: map, stickyTotal: x, tableWidth: total };
  }, [visibleCols, selW]);

  return (
    <>
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onScroll={scroll.syncBar}
        className="month-sheet-scroll flex-1 min-h-0 overflow-auto outline-none"
      >
        {rows.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-base-content/50">
            {emptyText}
          </div>
        ) : (
          <table
            className="border-separate border-spacing-0 table-fixed text-[12.5px]"
            style={{ width: tableWidth }}
          >
            <colgroup>
              {isAdmin && <col style={{ width: SELECT_W }} />}
              {visibleCols.map((c) => (
                <col key={c.key} style={{ width: c.width }} />
              ))}
            </colgroup>

            <thead>
              <tr>
                {isAdmin && (
                  <th
                    className="sticky top-0 left-0 z-30 h-9 px-0 bg-base-200 border-b border-r border-base-content/10 text-center"
                    style={{ height: HEADER_H }}
                  >
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs align-middle"
                      checked={selection.allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = selection.someSelected;
                      }}
                      onChange={selection.toggleAll}
                      title="Seleccionar todas las filas visibles"
                    />
                  </th>
                )}
                {visibleCols.map((c) => {
                  const hid = hiddenAfter.get(c.key);
                  return (
                    <th
                      key={c.key}
                      style={{
                        height: HEADER_H,
                        ...(c.fixed ? { left: lefts.get(c.key) } : null),
                      }}
                      className={[
                        "sticky top-0 h-9 px-2 text-left text-[10.5px] font-bold uppercase tracking-wider text-base-content/55 bg-base-200 border-b border-r border-base-content/10 whitespace-nowrap overflow-hidden text-ellipsis",
                        c.fixed ? "z-30" : "z-20",
                        c.center ? "text-center" : "",
                        hid ? "pr-9" : "",
                      ].join(" ")}
                    >
                      {c.label}
                      {hid && (
                        <button
                          type="button"
                          onClick={() => showColumns(hid.map((h) => h.key))}
                          title={`Mostrar: ${hid.map((h) => h.label).join(", ")}`}
                          className="absolute right-0 top-0 h-full px-1.5 flex items-center gap-0.5 bg-amber-100 text-amber-800 hover:bg-amber-200 border-l border-amber-300 normal-case tracking-normal"
                        >
                          <EyeOff size={11} />
                          <span className="text-[10px] font-bold">
                            {hid.length}
                          </span>
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {rows.map((ev, ri) => (
                <MonthSheetRow
                  key={ev.id}
                  ev={ev}
                  rowIndex={ri}
                  isAdmin={isAdmin}
                  visibleCols={visibleCols}
                  lefts={lefts}
                  stickyTotal={stickyTotal}
                  ctx={ctx}
                  selected={selection.selected.has(ev.id)}
                  dayStart={firstOfDay.has(ev.id)}
                  activeKey={grid.active?.id === ev.id ? grid.active.k : null}
                  editing={grid.editing?.id === ev.id ? grid.editing : null}
                  saving={feedback.saving}
                  savedKey={feedback.savedKey}
                  onToggleRow={selection.toggleRow}
                  onActivate={(id, k) => grid.setActive({ id, k })}
                  onStartEdit={grid.startEdit}
                  onCommit={grid.commitEditor}
                  onCancelEdit={grid.cancelEdit}
                  onFocusGrid={grid.focusGrid}
                  onOpenTour={onSelectEvent}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Barra de scroll horizontal siempre visible */}
      <style>{`.month-sheet-scroll::-webkit-scrollbar:horizontal{height:0}`}</style>
      {scroll.bar.show && (
        <div className="flex-none px-3 py-2 border-t border-base-content/10 bg-base-100">
          <div
            ref={scroll.trackRef}
            onPointerDown={scroll.onTrackDown}
            className="relative h-2.5 rounded-full bg-base-content/10 cursor-pointer"
          >
            <div
              onPointerDown={scroll.onThumbDown}
              className="absolute top-0 h-full rounded-full bg-base-content/35 hover:bg-base-content/55 active:bg-primary transition-colors cursor-grab active:cursor-grabbing touch-none"
              style={{
                left: `${scroll.bar.left}%`,
                width: `${scroll.bar.width}%`,
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
