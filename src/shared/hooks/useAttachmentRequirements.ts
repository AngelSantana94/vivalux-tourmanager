import { useEffect, useState } from "react";
import {
  fetchAttachmentRequirements,
  REQUIRE_ALL,
  type AttachmentRequirements,
} from "../domain/tours/attachmentRequirements.adapter";

// `requirements` es null mientras carga. Se vuelve a pedir si cambia el
// operador o el proveedor del tour (cuando la coordinadora guarda la edición).
export function useAttachmentRequirements(
  tourId: string,
  operatorId: string | null,
  providerId: string | null,
): { requirements: AttachmentRequirements | null } {
  const [requirements, setRequirements] =
    useState<AttachmentRequirements | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchAttachmentRequirements(tourId)
      .then((value) => {
        if (!cancelled) setRequirements(value);
      })
      .catch((err) => {
        console.error("Error cargando qué archivos exige el tour:", err);
        if (!cancelled) setRequirements(REQUIRE_ALL);
      });

    return () => {
      cancelled = true;
    };
  }, [tourId, operatorId, providerId]);

  return { requirements };
}
