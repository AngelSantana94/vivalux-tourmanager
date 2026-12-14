import { useEffect, useState } from "react";
import { fetchGuideAvatars } from "../domain/guides";

/**
 * Recibe IDs de guides y devuelve un mapa guides.id -> profiles.avatar_url.
 */
export default function useGuideAvatars(guideIds: string[]) {
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});

  // Clave estable para no volver a consultar en cada render.
  const key = Array.from(new Set(guideIds)).sort().join(",");

  useEffect(() => {
    if (!key) {
      setAvatars({});
      return;
    }

    let cancelled = false;

    fetchGuideAvatars(key.split(","))
      .then((map) => {
        if (!cancelled) setAvatars(map);
      })
      .catch((err: unknown) => {
        // Igual que antes: si falla, se mantienen los avatares anteriores.
        console.error(err instanceof Error ? err.message : err);
      });

    return () => {
      cancelled = true;
    };
  }, [key]);

  return avatars;
}
