import {
  Bus,
  Phone,
  Ticket,
  Utensils,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { BruselasKey, SlotDef } from "./types";

// Puestos de guía, en el orden en que se van rellenando.
export const SLOTS: SlotDef[] = [
  { slot: "guide_lead_id", labelKey: "lead" },
  { slot: "backup_1_id", labelKey: "backup1" },
  { slot: "backup_2_id", labelKey: "backup2" },
  { slot: "backup_3_id", labelKey: "backup3" },
];

// En los tours de Bruselas se muestran SIEMPRE (aunque estén vacíos) y se
// pueden rellenar desde la app; en los de Brujas no se pintan.
export const BRUSELAS_FIELDS: {
  key: BruselasKey;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  i18n: string;
  label: string;
  rows: number;
}[] = [
  {
    key: "visita_o_tour",
    icon: Ticket,
    iconBg: "bg-rose-100",
    iconColor: "text-rose-600",
    i18n: "tourInfo.visit",
    label: "Visita o tour",
    rows: 6,
  },
  {
    key: "almuerzo",
    icon: Utensils,
    iconBg: "bg-lime-100",
    iconColor: "text-lime-700",
    i18n: "tourInfo.lunch",
    label: "Almuerzo",
    rows: 3,
  },
  {
    key: "cena",
    icon: UtensilsCrossed,
    iconBg: "bg-fuchsia-100",
    iconColor: "text-fuchsia-600",
    i18n: "tourInfo.dinner",
    label: "Cena",
    rows: 3,
  },
  {
    key: "transporte",
    icon: Bus,
    iconBg: "bg-indigo-100",
    iconColor: "text-indigo-600",
    i18n: "tourInfo.transport",
    label: "Transporte",
    rows: 3,
  },
  {
    key: "contacto_transporte",
    icon: Phone,
    iconBg: "bg-stone-100",
    iconColor: "text-stone-600",
    i18n: "tourInfo.transportContact",
    label: "Contacto transporte",
    rows: 3,
  },
];

export const NOTES_MAX_LINES = 8;

// Clases que se repiten en casi todas las tarjetas de la ficha.
export const SECTION_CARD =
  "min-w-0 overflow-hidden rounded-none lg:rounded-2xl border-y lg:border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white shadow-none lg:shadow-sm";
export const ROW_LABEL =
  "text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0 pt-2.5";
export const ROW_BOX =
  "flex items-start gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 border-b border-base-content/8 last:border-none";
