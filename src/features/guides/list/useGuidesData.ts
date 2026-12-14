import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchGuides, fetchProfileBadges } from "../services/guides.adapter";
import type { Guide } from "../types";
import { groupByTier } from "./guideOrder";

// ADMIN: todos los guías + sus fotos y roles. Solo el admin carga la lista.
export function useGuidesData(isAdmin: boolean) {
  const [guides, setGuides] = useState<Guide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // profiles.id (= guides.user_id) -> avatar_url / ¿es admin?
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [admins, setAdmins] = useState<Record<string, boolean>>({});

  const loadGuides = useCallback(async (showSpinner: boolean) => {
    if (showSpinner) setLoading(true);
    setError(null);

    let loaded: Guide[];
    try {
      loaded = await fetchGuides();
    } catch (err) {
      console.error("Error cargando guías:", err);
      // En un refresco silencioso se conserva la lista que ya había.
      if (showSpinner) {
        setError("No se pudieron cargar las guías.");
        setGuides([]);
      }
      setLoading(false);
      return;
    }

    setGuides(loaded);
    setLoading(false);

    const userIds = loaded
      .map((guide) => guide.user_id)
      .filter((id): id is string => Boolean(id));

    try {
      const badges = await fetchProfileBadges(userIds);
      setAvatars(badges.avatars);
      setAdmins(badges.admins);
    } catch (err) {
      console.error("Error cargando fotos de perfil:", err);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    void loadGuides(true);
  }, [isAdmin, loadGuides]);

  const byTier = useMemo(() => groupByTier(guides), [guides]);

  return { guides, setGuides, loading, error, avatars, admins, loadGuides, byTier };
}
