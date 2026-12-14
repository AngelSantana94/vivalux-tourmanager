import { createPortal } from "react-dom";
import type { CalendarEvent, GuideSlot } from "../../../shared/domain/tours";
import useIsMobile from "../../../shared/hooks/useIsMobile";
import { useAuth } from "../../auth";
import { ConfirmCancelDialog, ConfirmDeleteDialog } from "./ConfirmDialogs";
import EventBanner from "./EventBanner";
import EventBody from "./event-body";
import EventHeader from "./EventHeader";
import type { UpdateTourFn } from "./types";
import { useTourForm } from "./useTourForm";
import { useTourStatus } from "./useTourStatus";

interface EventPageProps {
  event: CalendarEvent;
  onBack: () => void;
  // Borrado del tour (solo admin). Debe lanzar el error si falla, para que
  // aquí se muestre el alert. Si el padre no lo pasa, el botón no aparece.
  onDelete?: (eventId: string) => void | Promise<void>;
  onUpdate: UpdateTourFn;
  onAssignGuide: (
    tourId: string,
    guideId: string,
    slot: GuideSlot,
  ) => Promise<void>;
  onUnassignGuide: (tourId: string, slot: GuideSlot) => Promise<void>;
}

export default function EventPage({
  event,
  onBack,
  onDelete,
  onUpdate,
  onAssignGuide,
  onUnassignGuide,
}: EventPageProps) {
  const { isAdmin } = useAuth();
  const isMobile = useIsMobile();
  const { form, setForm, radios, setRadios, editing, handleToggleEdit } =
    useTourForm(event, isAdmin, onUpdate);
  const state = useTourStatus({ event, isAdmin, onBack, onDelete, onUpdate });
  const {
    isCancelled,
    isFinalized,
    canDelete,
    savingStatus,
    confirmCancelOpen,
    setConfirmCancelOpen,
    confirmDeleteOpen,
    setConfirmDeleteOpen,
    deleting,
    handleToggleCancel,
    handleConfirmCancel,
    handleConfirmDelete,
  } = state;

  const page = (
    // Móvil: pantalla completa por encima de todo (z-[999]).
    // md en adelante: exactamente como antes (en flujo, sin z).
    <div className="fixed inset-0 z-[999] flex flex-col bg-base-100 overflow-hidden md:static md:inset-auto md:z-auto md:h-full md:w-full md:bg-base-200/30">
      <EventHeader
        onBack={onBack}
        onEdit={handleToggleEdit}
        editing={editing}
        isCancelled={isCancelled}
        onToggleCancel={handleToggleCancel}
        togglingCancel={savingStatus}
        // ★ ADMIN — el bloqueo del header no aplica a la coordinadora: si no,
        // no podría entrar en edición para llegar al selector de estado y
        // reabrir un tour finalizado.
        locked={isFinalized && !isAdmin}
        onRequestDelete={
          canDelete ? () => setConfirmDeleteOpen(true) : undefined
        }
        deleting={deleting}
      />

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain md:overscroll-auto p-0 pb-[env(safe-area-inset-bottom)] md:p-5 flex flex-col gap-0 md:gap-4 max-w-6xl mx-auto w-full">
        {/* ── Banner ── */}
        <div className="shrink-0 md:rounded-2xl overflow-hidden md:shadow-sm md:border border-base-content/10">
          <EventBanner
            event={event}
            language={form.language}
            editing={editing}
            isAdmin={isAdmin}
            state={state}
          />

          <EventBody
            event={event}
            form={form}
            setForm={setForm}
            editing={editing}
            onAssignGuide={onAssignGuide}
            onUnassignGuide={onUnassignGuide}
            radios={radios}
            onRadiosChange={setRadios}
          />
        </div>
      </div>

      {confirmCancelOpen && (
        <ConfirmCancelDialog
          saving={savingStatus}
          onCancel={() => setConfirmCancelOpen(false)}
          onConfirm={handleConfirmCancel}
        />
      )}
      {confirmDeleteOpen && (
        <ConfirmDeleteDialog
          tourName={event.tour}
          deleting={deleting}
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );

  // En móvil se pinta directamente en <body>: así ningún ancestro del
  // calendario (con su z-index o su overflow) puede taparlo ni recortarlo.
  return isMobile && typeof document !== "undefined"
    ? createPortal(page, document.body)
    : page;
}
