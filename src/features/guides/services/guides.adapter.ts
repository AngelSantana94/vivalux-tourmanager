import { supabase } from "../../../lib/supabaseClient";
import type { Guide } from "../types";
import { TIER_IDS, type GuideTier } from "../list/GuideTiers";

// La BD guarda la categoría como texto: solo se aceptan las conocidas
// (cualquier otra cosa cuenta como "sin categoría", es decir, standard).
function toGuideTier(value: unknown): GuideTier | null {
  return TIER_IDS.find((tier) => tier === value) ?? null;
}

export function toGuide<R extends { tier?: unknown }>(
  row: R,
): Omit<R, "tier"> & { tier: GuideTier | null } {
  return { ...row, tier: toGuideTier(row.tier) };
}

// ─── GUÍA: su propio registro ───────────────────────────────────────────────
// guides.user_id -> profiles.id -> auth.users.id
export async function fetchMyGuideId(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("guides")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}

// ─── ADMIN: lista completa, en el orden manual de cada categoría ───────────
export async function fetchGuides(): Promise<Guide[]> {
  const { data, error } = await supabase
    .from("guides")
    .select("*")
    .order("sort_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toGuide);
}

// Fotos y roles viven en profiles (profiles.id = guides.user_id).
// Una sola consulta para todos los guías que tienen cuenta.
export async function fetchProfileBadges(userIds: string[]): Promise<{
  avatars: Record<string, string | null>;
  admins: Record<string, boolean>;
}> {
  const avatars: Record<string, string | null> = {};
  const admins: Record<string, boolean> = {};
  if (userIds.length === 0) return { avatars, admins };

  const { data, error } = await supabase
    .from("profiles")
    .select("id, avatar_url, role")
    .in("id", userIds);
  if (error) throw new Error(error.message);

  for (const profile of data ?? []) {
    avatars[profile.id] = profile.avatar_url ?? null;
    admins[profile.id] = profile.role === "admin";
  }
  return { avatars, admins };
}

// Guarda el orden completo de una categoría (y la categoría, para poder mover
// guías entre ellas). Devuelve false si alguna actualización falla.
export async function saveTierOrder(
  tier: GuideTier,
  ordered: { id: string }[],
): Promise<boolean> {
  if (ordered.length === 0) return true;

  const results = await Promise.all(
    ordered.map((guide, index) =>
      supabase
        .from("guides")
        .update({ tier, sort_order: index })
        .eq("id", guide.id),
    ),
  );

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("Error guardando orden de guías:", failed.error);
    return false;
  }
  return true;
}
