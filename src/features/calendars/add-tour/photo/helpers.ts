import { TOUR_FIELDS } from "./constants";
import type { Item } from "./types";

export const isEdited = (it: Item) =>
  TOUR_FIELDS.some((f) => (it.cur[f] ?? null) !== (it.orig[f] ?? null));

export const typeKey = (s: string) => s.trim().toLowerCase();

export const errText = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;
