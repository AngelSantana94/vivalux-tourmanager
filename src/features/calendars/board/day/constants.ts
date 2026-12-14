import { Clock, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import type { Period } from "./types";

// ─── FRANJAS ────────────────────────────────────────────────────────────────
// Mismo orden que BoardWeek y el panel de guías: Fullday / AM / PM / NT.
// Cada franja es una banda horizontal con su cabecera; solo se pintan las que
// tienen tours ese día. Los textos salen del diccionario `boardDay`
// (period.FULLDAY.title…); si no existen todavía se usan estos de reserva.
export const PERIOD_ORDER: Period[] = ["FULLDAY", "AM", "PM", "NT"];

export const PERIOD_META: Record<
  Period,
  { icon: LucideIcon; title: string; hint: string; tone: string }
> = {
  FULLDAY: {
    icon: Sun,
    title: "Fullday",
    hint: "Día completo",
    tone: "text-primary bg-primary/10",
  },
  AM: {
    icon: Sunrise,
    title: "AM",
    hint: "Mañana",
    tone: "text-amber-500 bg-amber-500/10",
  },
  PM: {
    icon: Sunset,
    title: "PM",
    hint: "Tarde",
    tone: "text-orange-500 bg-orange-500/10",
  },
  NT: {
    icon: Clock,
    title: "Sin franja",
    hint: "Sin hora definida",
    tone: "text-base-content/60 bg-base-content/10",
  },
};

// ─── AJUSTES DE LA TARJETA ──────────────────────────────────────────────────
// Línea fina que separa la cabecera del bloque de guías. Es una constante para
// poder cambiarle el color (p. ej. al degradado rosa) tocando solo esta línea.
export const CARD_DIVIDER = "bg-white/35";
