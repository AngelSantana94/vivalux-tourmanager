import { Camera, FileText } from "lucide-react";
import type { AttachmentKind, TourGuide } from "../../../shared/domain/tours";

export interface KindConfig {
  kind: AttachmentKind;
  label: string;
  itemLabel: string;
  icon: React.ReactNode;
  accept: string;
}

export const KINDS: KindConfig[] = [
  {
    kind: "pax_photo",
    label: "Foto de grupo",
    itemLabel: "Foto",
    icon: <Camera size={15} />,
    accept: "image/*",
  },
  {
    kind: "voucher_photo",
    label: "Voucher",
    itemLabel: "Voucher",
    icon: <FileText size={15} />,
    accept: "image/*,application/pdf",
  },
];

export const LABEL_BY_SLOT: Record<TourGuide["slot"], string> = {
  lead: "Guía Lead",
  backup1: "Back-up 1",
  backup2: "Back-up 2",
  backup3: "Back-up 3",
};

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function formatCompletedAt(iso: string): string {
  return new Date(iso).toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
