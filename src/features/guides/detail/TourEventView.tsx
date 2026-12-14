import { useEffect, useRef } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { EventPage, useSupabaseEvents } from "../../calendars";

// ─── TOUR ABIERTO DESDE UNA TARJETA DEL CALENDARIO ──────────────────────────
// La misma pantalla que abre CalendarView (EventPage, con EventBody dentro) y
// los mismos handlers de useSupabaseEvents. Es un componente aparte para que la
// lista de eventos solo se descargue cuando de verdad se abre un tour.
export default function TourEventView({
  tourId,
  onClose,
}: {
  tourId: string;
  onClose: () => void;
}) {
  const {
    events,
    loading,
    refetch,
    updateEvent,
    removeEvent,
    assignGuide,
    unassignGuide,
  } = useSupabaseEvents();

  const event = events.find((e) => e.id === tourId) ?? null;
  const refetchedRef = useRef(false);

  // Si el tour no está en la lista (p. ej. se acaba de asignar y la lista se
  // cargó antes), se recarga una sola vez.
  useEffect(() => {
    if (loading || event || refetchedRef.current) return;
    refetchedRef.current = true;
    refetch();
  }, [loading, event, refetch]);

  if (!event) {
    return (
      <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 text-base-content/50">
        {loading ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-sm">Cargando tour...</span>
          </>
        ) : (
          <>
            <p className="text-sm">No se encontró el tour.</p>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm btn-ghost"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <EventPage
      event={event}
      onBack={onClose}
      onDelete={(eventId) => {
        removeEvent(eventId);
      }}
      onUpdate={updateEvent}
      onAssignGuide={assignGuide}
      onUnassignGuide={unassignGuide}
    />
  );
}
