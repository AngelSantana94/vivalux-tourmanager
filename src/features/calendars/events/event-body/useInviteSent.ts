import { useCallback, useEffect, useState } from "react";
import { fetchInviteSentAt } from "../../services/guideInvite.adapter";

// Invitaciones enviadas. Fuente de verdad: tour_assignments.invite_sent_at.
// `assignmentsKey` cambia si se asigna otro guía o si una asignación cambia
// de estado, y fuerza una nueva lectura.
export function useInviteSent(
  tourId: string,
  isAdmin: boolean,
  assignmentsKey: string,
) {
  // Mapa: id de asignación -> fecha de envío.
  const [inviteSentAt, setInviteSentAt] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;

    fetchInviteSentAt(tourId)
      .then((sent) => {
        if (!cancelled) setInviteSentAt(sent);
      })
      .catch((err) => {
        if (!cancelled) console.error("Error cargando invitaciones enviadas:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [tourId, isAdmin, assignmentsKey]);

  const markSent = useCallback((assignmentId: string) => {
    setInviteSentAt((prev) => ({
      ...prev,
      [assignmentId]: new Date().toISOString(),
    }));
  }, []);

  return { inviteSentAt, markSent };
}
