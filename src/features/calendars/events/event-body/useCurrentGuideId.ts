import { useEffect, useState } from "react";
import { fetchCurrentGuideId } from "../../../../shared/domain/tours";

// Guía de la cuenta que está viendo la pantalla (null si es solo admin o no
// está vinculada a ningún guía). Sirve para saber qué asignación es "mía".
export function useCurrentGuideId(): string | null {
  const [guideId, setGuideId] = useState<string | null>(null);

  useEffect(() => {
    fetchCurrentGuideId()
      .then(setGuideId)
      .catch(() => setGuideId(null));
  }, []);

  return guideId;
}
