import { ExternalLink } from "lucide-react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import {
  eventProviderColor,
  type CalendarEvent,
} from "../../../../shared/domain/tours";
import CellEditor from "./CellEditor";
import { HEADER_H, ROW_DEFAULT, ROW_STYLE } from "./constants";
import Dash from "./Dash";
import GuideValue from "./GuideValue";
import { metaOf, statusOf, textOn } from "./helpers";
import type { Column, Ctx, EditingCell, Move } from "./types";

// ─── UNA FILA DE LA HOJA ────────────────────────────────────────────────────
// Pinta las celdas de un tour: casilla (admin), valor / editor / guía de cada
// columna visible, y los detalles que dependen de la fila (color del estado,
// franja del proveedor, separador de día, velo de selección).
export default function MonthSheetRow({
  ev,
  rowIndex,
  isAdmin,
  visibleCols,
  lefts,
  stickyTotal,
  ctx,
  selected,
  dayStart,
  activeKey,
  editing,
  saving,
  savedKey,
  onToggleRow,
  onActivate,
  onStartEdit,
  onCommit,
  onCancelEdit,
  onFocusGrid,
  onOpenTour,
}: {
  ev: CalendarEvent;
  rowIndex: number;
  isAdmin: boolean;
  visibleCols: Column[];
  lefts: Map<string, number>;
  stickyTotal: number;
  ctx: Ctx;
  selected: boolean;
  dayStart: boolean;
  activeKey: string | null; // columna activa de esta fila (si la hay)
  editing: EditingCell | null; // editor abierto en esta fila (si lo hay)
  saving: Set<string>;
  savedKey: string | null;
  onToggleRow: (id: string, shift: boolean) => void;
  onActivate: (id: string, colKey: string) => void;
  onStartEdit: (
    id: string,
    colKey: string,
    initial?: string,
    cell?: Element | null,
  ) => void;
  onCommit: (ev: CalendarEvent, col: Column, raw: string, move: Move) => void;
  onCancelEdit: () => void;
  onFocusGrid: () => void;
  onOpenTour: (id: string) => void;
}) {
  const cancelled = statusOf(ev) === "Cancelado";
  const stripe = eventProviderColor(ev.meta);
  const rowBg = ROW_STYLE[statusOf(ev)] ?? ROW_DEFAULT;
  const firstKey = isAdmin ? "__sel" : visibleCols[0].key;

  // Estilos comunes de la celda: franja del proveedor, separador de día y velo
  // azul si la fila está seleccionada.
  const common = (key: string): CSSProperties => ({
    scrollMarginTop: HEADER_H,
    scrollMarginLeft: stickyTotal,
    ...(key === firstKey ? { borderLeft: `4px solid ${stripe}` } : null),
    ...(dayStart && rowIndex > 0
      ? { borderTop: "2px solid rgba(15,23,42,0.45)" }
      : null),
    ...(selected
      ? { boxShadow: "inset 0 0 0 9999px rgba(37,99,235,0.16)" }
      : null),
  });

  return (
    <tr
      data-day={dayStart ? ev.date : undefined}
      className={`group ${cancelled ? "opacity-60" : ""}`}
    >
      {isAdmin && (
        <td
          style={common("__sel")}
          onMouseDown={(e) => {
            // Mayús + clic no debe seleccionar texto del navegador.
            if (e.shiftKey) e.preventDefault();
          }}
          onClick={(e) => onToggleRow(ev.id, e.shiftKey)}
          className={`sticky left-0 z-10 h-9 px-0 text-center border-b border-r border-black/10 cursor-pointer select-none ${rowBg}`}
        >
          <input
            type="checkbox"
            className="checkbox checkbox-xs align-middle pointer-events-none"
            checked={selected}
            readOnly
            tabIndex={-1}
          />
        </td>
      )}

      {visibleCols.map((col) => {
        const isActive = activeKey === col.key;
        const isEditing = editing?.k === col.key;
        const key = `${ev.id}:${col.key}`;
        const isSaving = saving.has(key);
        const provBg =
          col.key === "provider" && metaOf(ev).providerId
            ? eventProviderColor(ev.meta)
            : null;
        const missingLead =
          col.slot === "guide_lead_id" && !metaOf(ev).guideLead && !cancelled;
        const locked = col.editable ? !col.editable(ev) : false;

        return (
          <td
            key={col.key}
            data-cell={key}
            onMouseDown={(e: ReactMouseEvent<HTMLTableCellElement>) => {
              if (isEditing) return;
              const wasActive = isActive;
              onActivate(ev.id, col.key);
              onFocusGrid();
              // En celdas tipo "pastilla" un segundo clic abre el editor.
              if (
                wasActive &&
                (col.kind === "guide" || col.kind === "select")
              ) {
                e.preventDefault();
                onStartEdit(ev.id, col.key, undefined, e.currentTarget);
              }
            }}
            onDoubleClick={(e) =>
              onStartEdit(ev.id, col.key, undefined, e.currentTarget)
            }
            style={{
              ...common(col.key),
              ...(col.fixed ? { left: lefts.get(col.key) } : null),
              ...(provBg && savedKey !== key
                ? { backgroundColor: provBg, color: textOn(provBg) }
                : null),
            }}
            className={[
              "relative h-9 px-2 border-b border-r border-black/10 overflow-hidden whitespace-nowrap text-ellipsis transition-colors text-slate-800",
              col.fixed ? "sticky z-10" : "",
              savedKey === key
                ? "bg-emerald-300"
                : missingLead
                  ? "bg-rose-200"
                  : provBg
                    ? ""
                    : rowBg,
              col.center ? "text-center" : "",
              col.kind === "readonly" || locked || !isAdmin
                ? ""
                : "cursor-cell",
              isActive
                ? "outline outline-2 outline-primary [outline-offset:-2px] z-[5]"
                : "",
            ].join(" ")}
          >
            {isEditing ? (
              <CellEditor
                col={col}
                ev={ev}
                ctx={ctx}
                initial={editing?.initial}
                onCommit={(raw, move) => onCommit(ev, col, raw, move)}
                onCancel={onCancelEdit}
              />
            ) : col.kind === "guide" && col.slot ? (
              <GuideValue ev={ev} slot={col.slot} guidesById={ctx.guidesById} />
            ) : col.render ? (
              col.render(ev, ctx)
            ) : (
              col.value(ev) || <Dash />
            )}

            {/* Columna del tour: abrir el tour completo */}
            {col.key === "tour" && !isEditing && (
              <button
                type="button"
                title="Abrir tour"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => onOpenTour(ev.id)}
                className="absolute right-1 top-1/2 -translate-y-1/2 size-6 rounded-md hidden group-hover:flex items-center justify-center bg-base-100 border border-base-content/15 text-base-content/60 hover:text-primary"
              >
                <ExternalLink size={12} />
              </button>
            )}

            {isSaving && (
              <span className="absolute right-1.5 top-1/2 -translate-y-1/2 loading loading-spinner loading-xs text-primary" />
            )}
          </td>
        );
      })}
    </tr>
  );
}
