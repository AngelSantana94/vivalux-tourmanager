import { useCallback, useEffect, useState } from "react";
import {
  fetchTourAttachments,
  fetchTourGuides,
  type TourAttachmentsData,
  type TourGuide,
} from "../../../../shared/domain/tours";

// Adjuntos del tour (fotos + completed_at) y guías asignados (para la
// revisión de fotos de la coordinadora). Un tour está finalizado si tiene
// completed_at o si su estado ya es "Finalizado".
export function useTourFiles(
  tourId: string,
  status: string | null | undefined,
  isAdmin: boolean,
) {
  const [attachments, setAttachments] = useState<TourAttachmentsData | null>(
    null,
  );
  const [tourGuides, setTourGuides] = useState<TourGuide[]>([]);

  const refresh = useCallback(async () => {
    try {
      setAttachments(await fetchTourAttachments(tourId));
    } catch (err) {
      console.error("Error cargando adjuntos del tour:", err);
    }
  }, [tourId]);

  // Al cambiar de tour se vacía lo anterior.
  useEffect(() => {
    setAttachments(null);
  }, [tourId]);

  // Se vuelve a leer al abrir el tour y cada vez que cambie su estado
  // (por ejemplo cuando pasa a Finalizado y el padre recarga los tours).
  useEffect(() => {
    void refresh();
  }, [refresh, status]);

  const isFinalized = attachments?.completedAt != null || status === "Finalizado";

  // Guías asignados (nombre + puesto) solo para la revisión de la admin.
  useEffect(() => {
    if (!isAdmin || !isFinalized) return;
    let cancelled = false;

    fetchTourGuides(tourId)
      .then((rows) => {
        if (!cancelled) setTourGuides(rows);
      })
      .catch((err) => {
        console.error("Error cargando guías del tour:", err);
        if (!cancelled) setTourGuides([]);
      });

    return () => {
      cancelled = true;
    };
  }, [tourId, isAdmin, isFinalized]);

  return { attachments, tourGuides, isFinalized };
}
