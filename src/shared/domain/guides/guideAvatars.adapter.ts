import { supabase } from "../../../lib/supabaseClient";

/**
 * Recibe IDs de guides y devuelve un mapa guides.id -> profiles.avatar_url.
 * Relación: guides.user_id -> profiles.id
 */
export async function fetchGuideAvatars(
  guideIds: string[],
): Promise<Record<string, string | null>> {
  const { data: guidesData, error: guidesError } = await supabase
    .from("guides")
    .select("id, user_id")
    .in("id", guideIds);

  if (guidesError) {
    throw new Error(
      `Error cargando guías para avatares: ${guidesError.message}`,
    );
  }

  const userIds = (guidesData ?? [])
    .map((g) => g.user_id)
    .filter((id): id is string => Boolean(id));

  if (userIds.length === 0) return {};

  const { data: profilesData, error: profilesError } = await supabase
    .from("profiles")
    .select("id, avatar_url")
    .in("id", userIds);

  if (profilesError) {
    throw new Error(`Error cargando fotos de perfil: ${profilesError.message}`);
  }

  const avatarByUser: Record<string, string | null> = {};
  profilesData?.forEach((p) => {
    avatarByUser[p.id] = p.avatar_url ?? null;
  });

  const map: Record<string, string | null> = {};
  (guidesData ?? []).forEach((g) => {
    map[g.id] = g.user_id ? (avatarByUser[g.user_id] ?? null) : null;
  });
  return map;
}
