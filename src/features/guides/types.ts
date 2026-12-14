import type { Database } from "../../types/database.types";
import type { GuideTier } from "./list/GuideTiers";

type GuideRow = Database["public"]["Tables"]["guides"]["Row"];
export type GuideUpdate = Database["public"]["Tables"]["guides"]["Update"];

// Un guía tal como lo usan las pantallas. `tier` se valida al leerlo (ver
// `toGuide`), y `avatar_url` no es columna de `guides`: viene de `profiles`.
export type Guide = Omit<GuideRow, "tier" | "avatar_url"> & {
  tier: GuideTier | null;
  avatar_url?: string | null;
};

export type ProfileRole = "admin" | "guide";

export type GuidePatch = Pick<
  GuideUpdate,
  | "name"
  | "email"
  | "city"
  | "phone"
  | "languages"
  | "fixed_days"
  | "notes"
  | "radio_quantity"
>;
