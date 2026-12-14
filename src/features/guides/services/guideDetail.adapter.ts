import { supabase } from "../../../lib/supabaseClient";
import type { Guide, GuidePatch, ProfileRole } from "../types";
import { toGuide } from "./guides.adapter";

// Guía + rol y foto de su perfil. El rol y la foto viven en profiles, no en
// guides (guides.user_id -> profiles.id). Si el perfil falla, se registra y el
// guía se muestra igualmente como "guía" y sin foto.
export async function fetchGuideWithProfile(
  guideId: string,
): Promise<{ guide: Guide; role: ProfileRole }> {
  const { data, error } = await supabase
    .from("guides")
    .select("*")
    .eq("id", guideId)
    .single();
  if (error) throw new Error(error.message);

  const guide: Guide = toGuide(data);
  if (!guide.user_id) return { guide, role: "guide" };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, avatar_url")
    .eq("id", guide.user_id)
    .maybeSingle();

  if (profileError) {
    console.error("Error cargando datos del perfil:", profileError.message);
  }

  return {
    guide: { ...guide, avatar_url: profile?.avatar_url ?? null },
    role: profile?.role === "admin" ? "admin" : "guide",
  };
}

export async function updateGuideRow(
  guideId: string,
  patch: GuidePatch,
): Promise<Guide> {
  const { data, error } = await supabase
    .from("guides")
    .update(patch)
    .eq("id", guideId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toGuide(data);
}

export async function updateProfileRole(
  userId: string,
  role: ProfileRole,
): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}
