import { X } from "lucide-react";
import ConfirmModal from "../../../../shared/ui/ConfirmModal";
import EditTourModal from "./EditTourModal";
import GuidePicker from "./GuidePicker";
import MonthSheetTable from "./MonthSheetTable";
import MonthSheetToolbar from "./MonthSheetToolbar";
import type { MonthSheetProps } from "./types";
import { useMonthSheet } from "./useMonthSheet";

// ─────────────────────────────────────────────────────────────────────────────
// Vista "Mes" — hoja de coordinación.
// Equivale a la pestaña "Agenda <Mes>" del Sheet de la coordinadora, pero
// conectada a la BD: cada celda se edita en el sitio y se guarda al instante.
//
//  · Cabeceras fijas: solo se desplaza el cuerpo; la barra horizontal queda
//    siempre pegada abajo.
//  · Casilla por fila (+ Mayús para rangos) → Duplicar / Editar / Borrar con
//    modales propios de la app.
//  · Columna de fecha editable, una por fila, como en el Sheet.
//  · Columnas ocultables (se recuerda la elección); las ocultas se señalan en
//    la cabecera con un aviso para no perderlas de vista.
//
// Solo la coordinadora (isAdmin) edita; el resto la ve en solo lectura.
// ─────────────────────────────────────────────────────────────────────────────
export default function MonthSheet(props: MonthSheetProps) {
  const {
    isAdmin,
    containerRef,
    columns,
    data,
    selection,
    feedback,
    actions,
    grid,
    scroll,
    emptyText,
    editTour,
  } = useMonthSheet(props);
  const { toast, setToast } = feedback;

  return (
    <div className="h-full bg-base-100 border border-base-content/10 rounded-xl shadow-xs overflow-hidden flex flex-col relative">
      <MonthSheetToolbar
        isAdmin={isAdmin}
        monthCount={data.monthEvents.length}
        stats={data.stats}
        search={data.search}
        onSearch={data.setSearch}
        statusFilter={data.statusFilter}
        onStatusFilter={data.setStatusFilter}
        onlyNoGuide={data.onlyNoGuide}
        onOnlyNoGuide={data.setOnlyNoGuide}
        selectedCount={selection.selectedEvents.length}
        onDuplicate={actions.askDuplicate}
        onEdit={actions.openEdit}
        onDelete={actions.askDelete}
        onClearSelection={selection.clear}
        hidden={columns.hidden}
        onToggleColumn={columns.toggleColumn}
        onShowAllColumns={columns.showAll}
      />

      <MonthSheetTable
        containerRef={containerRef}
        onKeyDown={grid.onGridKey}
        isAdmin={isAdmin}
        rows={data.rows}
        firstOfDay={data.firstOfDay}
        emptyText={emptyText}
        ctx={data.ctx}
        columns={columns}
        selection={selection}
        grid={grid}
        feedback={feedback}
        scroll={scroll}
        onSelectEvent={props.onSelectEvent}
      />

      {/* Selector de guía */}
      {grid.picker && grid.pickerEvent && (
        <GuidePicker
          ev={grid.pickerEvent}
          slot={grid.picker.slot}
          anchor={grid.picker.anchor}
          guidesById={data.guidesById}
          onClose={grid.closePicker}
          onPick={grid.pickGuide}
          onClear={grid.clearGuide}
        />
      )}

      {/* Modales */}
      {actions.confirm && (
        <ConfirmModal state={actions.confirm} onClose={actions.closeConfirm} />
      )}
      {editTour && (
        <EditTourModal
          ev={editTour}
          ctx={data.ctx}
          onClose={() => {
            actions.closeEdit();
            grid.focusGrid();
          }}
          onSave={(patch) => actions.saveEditedTour(editTour.id, patch)}
        />
      )}

      {/* Aviso */}
      {toast && (
        <div
          className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2 rounded-xl text-xs font-medium shadow-lg max-w-[80%] ${
            toast.kind === "ok"
              ? "bg-emerald-600 text-white"
              : "bg-error text-error-content"
          }`}
        >
          <span className="truncate">{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
