import type {
  WhatsappOverrides,
  WhatsappPreviewRow,
} from "../../services/whatsappTours.types";

export type LeaderRow = { id: string; name: string; phone: string | null };

export type ViewRow = WhatsappPreviewRow & {
  leader_phone?: string | null;
  leader_matched?: boolean;
};

export type Step = "paste" | "preview" | "done";

// ─── EDICIONES DE LA ADMIN ──────────────────────────────────────────────────
// Solo se guardan los campos que la admin cambió respecto a lo que detectó el
// parser. Se envían a la edge en confirmWhatsappTours(text, year, overrides),
// indexadas por row.index.
export type WhatsappRowOverride = WhatsappOverrides[number];
export type OverrideMap = Record<number, WhatsappRowOverride>;
