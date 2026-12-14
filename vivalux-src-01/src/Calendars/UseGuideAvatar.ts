import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

/**
 * Recibe IDs de guides y devuelve un mapa guides.id -> profiles.avatar_url.
 * Relación: guides.user_id -> profiles.id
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

    async function load() {
      const { data: guidesData, error: guidesError } = await supabase
        .from("guides")
        .select("id, user_id")
        .in("id", key.split(","));

      if (cancelled) return;

      if (guidesError || !guidesData) {
        console.error(
          "Error cargando guías para avatares:",
          guidesError?.message,
        );
        return;
      }

      const userIds = guidesData
        .map((g) => g.user_id)
        .filter((id): id is string => Boolean(id));

      if (userIds.length === 0) {
        setAvatars({});
        return;
      }

      const { data: profilesData, error: profilesError } = await supabase
        .from("profiles")
        .select("id, avatar_url")
        .in("id", userIds);

      if (cancelled) return;

      if (profilesError) {
        console.error("Error cargando fotos de perfil:", profilesError.message);
        return;
      }

      const avatarByUser: Record<string, string | null> = {};
      profilesData?.forEach((p) => {
        avatarByUser[p.id] = p.avatar_url ?? null;
      });

      const map: Record<string, string | null> = {};
      guidesData.forEach((g) => {
        map[g.id] = g.user_id ? (avatarByUser[g.user_id] ?? null) : null;
      });

      setAvatars(map);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [key]);

  return avatars;
}
