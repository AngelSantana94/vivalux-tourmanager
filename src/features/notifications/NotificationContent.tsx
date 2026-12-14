import {
  CalendarCheck,
  CalendarClock,
  CalendarMinus,
  CalendarPlus,
  BellRing,
  CalendarX,
  LifeBuoy,
  Ticket,
  MessageCircle,
  UserX,
  type LucideIcon,
} from "lucide-react";
import type {
  AppNotification,
  NotificationData,
} from "./services/notifications.adapter";
import type { NavTarget } from "./NavigationIntent";

// Blanco limpio en modo claro; en oscuro, el fondo del tema (misma técnica que
// usa DashboardLayout para el <main>).
export const PANEL_SURFACE =
  "bg-base-100 [html[data-theme='light']_&]:bg-white";

const SLOT_LABEL: Record<string, string> = {
  guide_lead_id: "guía lead",
  backup_1_id: "back-up 1",
  backup_2_id: "back-up 2",
  backup_3_id: "back-up 3",
};

export interface NotificationContent {
  icon: LucideIcon;
  accent: string;
  title: string;
  lines: string[];
  cta: string | null;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

// "2026-10-12" → "lun, 12 oct". Se fija el mediodía para evitar saltos de día
// por zona horaria.
function fmtDate(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("es", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function tourLine(d: NotificationData): string {
  return [d.tour_type, fmtDate(d.tour_date), d.start_time]
    .filter(Boolean)
    .join(" · ");
}

export function describeNotification(n: AppNotification): NotificationContent {
  const d = n.data ?? {};
  const guide = d.guide_name?.trim() || "Un guía";
  const tour = tourLine(d) || "Tour sin datos";
  const slot = d.slot ? (SLOT_LABEL[d.slot] ?? null) : null;

  switch (n.type) {
    case "assignment_new":
      return {
        icon: CalendarPlus,
        accent: "#3b82f6",
        title: "Tienes un tour nuevo",
        lines: [
          tour,
          slot
            ? `Como ${slot} · confírmalo cuanto antes`
            : "Confírmalo cuanto antes",
        ],
        cta: "Ver tour",
      };

    case "assignment_removed":
      return {
        icon: CalendarMinus,
        accent: "#f59e0b",
        title: "Te han quitado de un tour",
        lines: [tour],
        cta: "Ver tour",
      };

    case "assignment_accepted":
      return {
        icon: CalendarCheck,
        accent: "#10b981",
        title: `${guide} aceptó un tour`,
        lines: [tour, slot ? `Como ${slot}` : ""].filter(Boolean),
        cta: "Ver tour",
      };

    case "assignment_rejected":
      return {
        icon: CalendarX,
        accent: "#ef4444",
        title: `${guide} rechazó un tour`,
        lines: [
          tour,
          slot ? `Como ${slot} · hay que reasignarlo` : "Hay que reasignarlo",
        ],
        cta: "Ver tour",
      };

    case "tour_no_guide":
      return {
        icon: UserX,
        accent: "#f97316",
        title: "Tour sin guía asignado",
        lines: [tour, "En menos de 72 h · hay que asignar un guía"],
        cta: "Asignar guía",
      };

    case "tour_accept_reminder":
      return {
        icon: BellRing,
        accent: "#f59e0b",
        title: "Tienes un tour sin confirmar",
        lines: [
          tour,
          slot
            ? `Como ${slot} · quedan menos de 48 h, acéptalo o recházalo`
            : "Quedan menos de 48 h, acéptalo o recházalo",
        ],
        cta: "Ver tour",
      };

    case "tour_contact_reminder":
      return {
        icon: MessageCircle,
        accent: "#0ea5e9",
        title: "Tu tour es en menos de 48 h",
        lines: [
          tour,
          "Ponte en contacto con el guía correo o con el guía lead",
        ],
        cta: "Ver tour",
      };

    case "availability_sent": {
      const counts = [
        d.available
          ? plural(d.available, "día disponible", "días disponibles")
          : "",
        d.blocked ? plural(d.blocked, "día bloqueado", "días bloqueados") : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const from = fmtDate(d.from);
      const to = fmtDate(d.to);
      const range = from && to ? (from === to ? from : `${from} → ${to}`) : "";

      return {
        icon: CalendarClock,
        accent: "#8b5cf6",
        title: `${guide} envió su disponibilidad`,
        lines: [counts, range].filter(Boolean),
        cta: "Ver disponibilidad",
      };
    }

    case "support_ticket":
      return {
        icon: Ticket,
        accent: d.priority === "urgent" ? "#e11d48" : "#8b5cf6",
        title:
          d.kind === "suggestion"
            ? "Nueva sugerencia de una guía"
            : d.priority === "urgent"
              ? "Incidencia URGENTE de una guía"
              : "Nueva incidencia de una guía",
        lines: [guide, d.subject ?? "Sin asunto"],
        cta: null,
      };

    case "ticket_update": {
      const statusText: Record<string, string> = {
        open: "Abierto",
        in_progress: "En curso",
        resolved: "Resuelto",
        closed: "Cerrado",
      };
      return {
        icon: LifeBuoy,
        accent: "#10b981",
        title: d.has_reply
          ? "Coordinación ha respondido a tu ticket"
          : "Tu ticket ha cambiado de estado",
        lines: [
          d.subject ?? "Ticket",
          d.status ? `Estado: ${statusText[d.status] ?? d.status}` : "",
        ].filter(Boolean),
        cta: null,
      };
    }

    default:
      return {
        icon: CalendarClock,
        accent: "#64748b",
        title: "Notificación",
        lines: [],
        cta: null,
      };
  }
}

// Al tocar la notificación:
//  · avisos de tour  → calendario, abriendo ese tour.
//  · disponibilidad  → perfil del guía que la envió (GuidesView → detalle).
//    Si por lo que sea no trae guide_id, cae al calendario como antes.
export function targetFor(n: AppNotification): NavTarget | null {
  // Los tickets no abren el calendario aunque lleven un tour asociado.
  // TODO: cuando exista la vista "tickets" en NavTarget, navegar a ella.
  if (n.type === "support_ticket" || n.type === "ticket_update") return null;
  if (n.type === "availability_sent") {
    return n.guide_id
      ? { view: "guias", guideId: n.guide_id, tourId: null, date: null }
      : { view: "calendario", tourId: null, date: n.data?.from ?? null };
  }
  return n.tour_id
    ? { view: "calendario", tourId: n.tour_id, date: n.data?.tour_date ?? null }
    : null;
}

export function timeAgo(iso: string): string {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (seconds < 60) return "ahora";

  const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
  if (seconds < 3600) return rtf.format(-Math.floor(seconds / 60), "minute");
  if (seconds < 86400) return rtf.format(-Math.floor(seconds / 3600), "hour");
  if (seconds < 7 * 86400)
    return rtf.format(-Math.floor(seconds / 86400), "day");

  return new Date(iso).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
  });
}