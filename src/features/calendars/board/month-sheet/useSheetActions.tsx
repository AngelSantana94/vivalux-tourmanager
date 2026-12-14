import { useState, type Dispatch, type SetStateAction } from "react";
import {
  deleteTours,
  duplicateTour,
  type CalendarEvent,
  type TourUpdateInput,
} from "../../../../shared/domain/tours";
import type { ConfirmState } from "../../../../shared/ui/ConfirmModal";
import { errMsg } from "./helpers";
import TourList from "./TourList";
import type { Column, Toast } from "./types";

// ─── ACCIONES CON CONFIRMACIÓN ──────────────────────────────────────────────
// Guardar una celda (con aviso si se cancela un tour), duplicar, borrar y abrir
// el modal de edición. Este archivo es .tsx (y no .ts) porque los textos de los
// avisos llevan JSX.
export function useSheetActions({
  selectedEvents,
  clearSelection,
  setToast,
  run,
  onUpdate,
  onChanged,
}: {
  selectedEvents: CalendarEvent[];
  clearSelection: () => void;
  setToast: Dispatch<SetStateAction<Toast | null>>;
  run: (
    ev: CalendarEvent,
    colKey: string,
    job: () => Promise<void>,
  ) => Promise<void>;
  onUpdate: (id: string, data: TourUpdateInput) => Promise<void>;
  onChanged?: () => void | Promise<void>;
}) {
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [editTourId, setEditTourId] = useState<string | null>(null);

  // ── Guardar una celda ──
  function saveCell(ev: CalendarEvent, col: Column, raw: string) {
    if (!col.toPatch || raw === col.value(ev)) return;
    const patch = col.toPatch(raw);
    if (!patch) return;

    const go = () => run(ev, col.key, () => onUpdate(ev.id, patch));

    if (col.key === "status" && raw === "Cancelado") {
      setConfirm({
        title: "Cancelar tour",
        body: (
          <p>
            ¿Seguro que quieres marcar como <b>Cancelado</b> el tour{" "}
            <b>{ev.tour}</b>?
          </p>
        ),
        confirmLabel: "Sí, cancelar",
        cancelLabel: "No",
        onConfirm: go,
      });
      return;
    }
    void go();
  }

  // ── Duplicar ──
  function askDuplicate() {
    const evs = selectedEvents;
    if (evs.length === 0) return;
    setConfirm({
      title:
        evs.length === 1 ? "Duplicar tour" : `Duplicar ${evs.length} tours`,
      body: (
        <>
          <p>
            Se creará una copia con <b>toda la información</b> del tour (fecha,
            franja, proveedor, pax, notas…). No se copian los guías asignados.
          </p>
          <p className="mt-2">
            El ID de servicio de la copia será el original terminado en{" "}
            <b>X1</b> (o <b>X2</b>, <b>X3</b>… si ya existe). Después puedes
            cambiarlo.
          </p>
          <TourList events={evs} />
        </>
      ),
      confirmLabel: evs.length === 1 ? "Duplicar" : `Duplicar ${evs.length}`,
      onConfirm: async () => {
        const made: string[] = [];
        try {
          // En serie: así cada copia ve las anteriores y el X1/X2 no se pisa.
          for (const e of evs) {
            const r = await duplicateTour(e.id);
            made.push(r.serviceId ?? "(sin ID)");
          }
          clearSelection();
          setToast({
            kind: "ok",
            msg: `Duplicado: ${made.join(", ")}`,
          });
        } catch (err) {
          setToast({
            kind: "error",
            msg:
              (made.length
                ? `Se duplicaron ${made.length} (${made.join(", ")}). `
                : "") + errMsg(err),
          });
        } finally {
          if (made.length) await onChanged?.();
        }
      },
    });
  }

  // ── Borrar ──
  function askDelete() {
    const evs = selectedEvents;
    if (evs.length === 0) return;
    const ids = evs.map((e) => e.id);
    setConfirm({
      title: evs.length === 1 ? "Borrar tour" : `Borrar ${evs.length} tours`,
      body: (
        <>
          <p>
            {evs.length === 1
              ? "Vas a borrar este tour."
              : `Vas a borrar estos ${evs.length} tours.`}{" "}
            Se eliminará también <b>de forma permanente de la base de datos</b>,
            con sus guías asignados. Esta acción no se puede deshacer.
          </p>
          <TourList events={evs} />
        </>
      ),
      confirmLabel: "Borrar",
      onConfirm: async () => {
        try {
          await deleteTours(ids);
          clearSelection();
          setToast({
            kind: "ok",
            msg:
              ids.length === 1
                ? "Tour borrado"
                : `${ids.length} tours borrados`,
          });
          await onChanged?.();
        } catch (err) {
          setToast({ kind: "error", msg: errMsg(err) });
        }
      },
    });
  }

  // ── Editar (modal de una sola fila) ──
  function openEdit() {
    if (selectedEvents.length === 1) setEditTourId(selectedEvents[0].id);
  }

  // Guarda el modal de edición. Si falla, el error lo muestra el propio modal.
  async function saveEditedTour(id: string, patch: TourUpdateInput) {
    await onUpdate(id, patch);
    setToast({ kind: "ok", msg: "Cambios guardados" });
  }

  return {
    confirm,
    closeConfirm: () => setConfirm(null),
    editTourId,
    closeEdit: () => setEditTourId(null),
    saveCell,
    askDuplicate,
    askDelete,
    openEdit,
    saveEditedTour,
  };
}
