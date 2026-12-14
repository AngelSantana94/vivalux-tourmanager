// Periodo, estado, cancelación y borrado: se aplican al instante.
import { useState } from "react";
import type { CalendarEvent, TourPeriod } from "../../../shared/domain/tours";
import type { UpdateTourFn } from "./types";

export function useTourStatus({
  event,
  isAdmin,
  onBack,
  onDelete,
  onUpdate,
}: {
  event: CalendarEvent;
  isAdmin: boolean;
  onBack: () => void;
  onDelete?: (eventId: string) => void | Promise<void>;
  onUpdate: UpdateTourFn;
}) {
  const meta: NonNullable<CalendarEvent["meta"]> = event.meta ?? {};
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const status = meta.status ?? "Confirmado";
  const isCancelled = status === "Cancelado";
  // Finalizado = campos del tour bloqueados (ajusta el texto si en tu BD se guarda distinto).
  const isFinalized = status === "Finalizado";

  // Eliminar: solo la coordinadora (también en tours finalizados) y solo si
  // el padre pasó onDelete.
  const canDelete = isAdmin && !!onDelete;

  // ★ ADMIN — solo la coordinadora cambia el estado, y puede hacerlo siempre,
  // también en un tour finalizado (para reabrirlo).
  const canEditStatus = isAdmin;

  // ── Periodo (AM / PM / NT / FULLDAY) — reactivo, guarda al instante ─────
  const [period, setPeriod] = useState<TourPeriod>(meta.period ?? "NT");
  const [savingPeriod, setSavingPeriod] = useState(false);

  async function handlePeriodChange(value: TourPeriod) {
    const previous = period;
    setPeriod(value);
    setSavingPeriod(true);
    try {
      await onUpdate(event.id, { period: value });
    } catch {
      setPeriod(previous);
    } finally {
      setSavingPeriod(false);
    }
  }

  function handleToggleCancel() {
    if (isCancelled) {
      handleReactivate();
    } else {
      setConfirmCancelOpen(true);
    }
  }

  async function handleReactivate() {
    setSavingStatus(true);
    try {
      await onUpdate(event.id, { status: "Confirmado" });
    } finally {
      setSavingStatus(false);
    }
  }

  // Cambio de estado desde el selector (se aplica al instante, como el periodo).
  async function handleStatusChange(value: string) {
    if (!canEditStatus || value === status) return;

    // Cancelar mantiene su confirmación de siempre.
    if (value === "Cancelado") {
      setConfirmCancelOpen(true);
      return;
    }

    setSavingStatus(true);
    try {
      await onUpdate(event.id, { status: value });
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleConfirmCancel() {
    setSavingStatus(true);
    try {
      await onUpdate(event.id, { status: "Cancelado" });
      setConfirmCancelOpen(false);
    } finally {
      setSavingStatus(false);
    }
  }

  // Borra el tour y vuelve al calendario. Si onDelete lanza error, se avisa
  // y el diálogo queda abierto para poder reintentar o volver.
  async function handleConfirmDelete() {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(event.id);
      setConfirmDeleteOpen(false);
      onBack();
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo eliminar el tour");
    } finally {
      setDeleting(false);
    }
  }

  return {
    status,
    isCancelled,
    isFinalized,
    canDelete,
    canEditStatus,
    period,
    savingPeriod,
    handlePeriodChange,
    savingStatus,
    confirmCancelOpen,
    setConfirmCancelOpen,
    confirmDeleteOpen,
    setConfirmDeleteOpen,
    deleting,
    handleToggleCancel,
    handleStatusChange,
    handleConfirmCancel,
    handleConfirmDelete,
  };
}

export type TourStatusState = ReturnType<typeof useTourStatus>;
