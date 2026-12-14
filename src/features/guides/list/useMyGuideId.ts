import { useEffect, useState } from "react";
import { fetchMyGuideId } from "../services/guides.adapter";

// Un guía (no admin) necesita UNA sola cosa: el guides.id que corresponde al
// usuario que acaba de iniciar sesión.
export function useMyGuideId(userId: string | undefined, isAdmin: boolean) {
  const [myGuideId, setMyGuideId] = useState<string | null>(null);
  const [myGuideLoading, setMyGuideLoading] = useState(false);
  const [myGuideError, setMyGuideError] = useState<string | null>(null);

  useEffect(() => {
    if (isAdmin) {
      setMyGuideId(null);
      setMyGuideLoading(false);
      setMyGuideError(null);
      return;
    }

    if (!userId) {
      setMyGuideId(null);
      setMyGuideLoading(false);
      setMyGuideError("No se encontró el usuario autenticado.");
      return;
    }

    let cancelled = false;

    async function load(id: string) {
      setMyGuideLoading(true);
      setMyGuideError(null);

      try {
        const guideId = await fetchMyGuideId(id);
        if (cancelled) return;

        if (!guideId) {
          console.error("No se encontró un guía asociado al usuario:", id);
          setMyGuideId(null);
          setMyGuideError(
            "No se encontró tu perfil de guía. Contacta con el administrador.",
          );
        } else {
          setMyGuideId(guideId);
        }
      } catch (err) {
        if (cancelled) return;
        console.error("Error buscando el perfil del guía:", err);
        setMyGuideId(null);
        setMyGuideError("No se pudo cargar tu perfil de guía.");
      }

      if (!cancelled) setMyGuideLoading(false);
    }

    void load(userId);

    return () => {
      cancelled = true;
    };
  }, [isAdmin, userId]);

  return { myGuideId, myGuideLoading, myGuideError };
}
