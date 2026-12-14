// Carga de adjuntos, guías y usuario, y cierre del tour.
import { useCallback, useEffect, useState } from "react";
import {
  completeTour,
  fetchTourAttachments,
  fetchTourGuides,
  fetchViewer,
  type TourAttachmentsData,
  type TourGuide,
  type TourPhotos,
  type Viewer,
} from "../../../shared/domain/tours";
import { errorMessage } from "./attachmentsConfig";

export function useTourAttachments(tourId: string) {
  const [data, setData] = useState<TourAttachmentsData | null>(null);
  const [guides, setGuides] = useState<TourGuide[] | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [attachments, tourGuides, who] = await Promise.all([
        fetchTourAttachments(tourId),
        fetchTourGuides(tourId),
        fetchViewer(),
      ]);
      setData(attachments);
      setGuides(tourGuides);
      setViewer(who);
    } catch (err) {
      console.error("Error cargando adjuntos:", err);
      setLoadError(errorMessage(err, "No se pudieron cargar los adjuntos."));
    }
  }, [tourId]);

  useEffect(() => {
    load();
  }, [load]);

  function applyPhotos(photos: TourPhotos) {
    setData((prev) => (prev ? { ...prev, ...photos } : prev));
  }

  async function handleComplete() {
    setCompleting(true);
    setCompleteError(null);
    try {
      const iso = await completeTour(tourId);
      setData((prev) => (prev ? { ...prev, completedAt: iso } : prev));
    } catch (err) {
      console.error("Error finalizando el tour:", err);
      setCompleteError(errorMessage(err, "No se pudo finalizar el tour."));
    } finally {
      setCompleting(false);
    }
  }

  return {
    data,
    guides,
    viewer,
    loadError,
    load,
    applyPhotos,
    completing,
    completeError,
    handleComplete,
  };
}
