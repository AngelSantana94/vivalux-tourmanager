import { useEffect, useRef, useState } from "react";
import { useNavigationIntent } from "../../notifications";
import type { CalendarEvent } from "../../../shared/domain/tours";

// Llegada desde una notificación: coloca el calendario en el día pedido y abre
// el tour cuando está en la lista (recargándola una sola vez si no está).
export function useOpenTourFromIntent({
  events,
  loading,
  refetch,
  setSelectedDate,
  setSelectedEventId,
}: {
  events: CalendarEvent[];
  loading: boolean;
  refetch: () => unknown;
  setSelectedDate: (date: string) => void;
  setSelectedEventId: (id: string | null) => void;
}) {
  // La notificación deja en `target` la fecha y/o el tour. Aquí se consume:
  //  · date    → el calendario se coloca en ese día (ahí está el panel lateral
  //              con la disponibilidad de los guías).
  //  · tourId  → se abre ese tour (EventPage), donde el guía ve Aceptar /
  //              Rechazar y la coordinadora ve el estado de cada puesto.
  const { target, clear } = useNavigationIntent();
  const [pendingTourId, setPendingTourId] = useState<string | null>(null);
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;
  const refetchedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!target || target.view !== "calendario") return;

    if (target.date) setSelectedDate(target.date);

    if (target.tourId) {
      refetchedForRef.current = null;
      setPendingTourId(target.tourId);
    } else {
      setSelectedEventId(null); // aviso sin tour: se vuelve al calendario
    }

    clear();
  }, [target, clear]);

  // Abre el tour en cuanto está en la lista. Si no está (p. ej. se acaba de
  // asignar y la lista se cargó antes), se recarga una sola vez.
  useEffect(() => {
    if (!pendingTourId || loading) return;

    if (events.some((e) => e.id === pendingTourId)) {
      setSelectedEventId(pendingTourId);
      setPendingTourId(null);
      return;
    }

    if (refetchedForRef.current !== pendingTourId) {
      refetchedForRef.current = pendingTourId;
      refetchRef.current();
    }
  }, [pendingTourId, events, loading]);

  // Si el tour no aparece (borrado o sin permiso), se deja de esperar: así no
  // se abriría por sorpresa más tarde.
  useEffect(() => {
    if (!pendingTourId) return;
    const timer = setTimeout(() => setPendingTourId(null), 8000);
    return () => clearTimeout(timer);
  }, [pendingTourId]);
}
