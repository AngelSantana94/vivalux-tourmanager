import type { Item } from "./types";

// "HH:MM:SS" -> "HH:MM" (o null si no hay hora).
export const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

export const isEdited = (it: Item) =>
  (it.cur.grupo ?? null) !== (it.orig.grupo ?? null) ||
  it.cur.date !== it.orig.date ||
  hhmm(it.cur.start_time) !== hhmm(it.orig.start_time) ||
  (it.cur.pax ?? null) !== (it.orig.pax ?? null) ||
  (it.cur.phone ?? null) !== (it.orig.phone ?? null) ||
  (it.cur.leader ?? null) !== (it.orig.leader ?? null);
