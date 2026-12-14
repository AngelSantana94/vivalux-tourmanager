import { ChevronRight, X } from "lucide-react";
import type { AppNotification } from "./services/notifications.adapter";
import { describeNotification, timeAgo } from "./NotificationContent";

interface Props {
  notification: AppNotification;
  onOpen: (n: AppNotification) => void;
  onDelete: (id: string) => void;
}

// Toda la tarjeta es el botón: tocarla lleva al tour / disponibilidad.
// La X (hermana, no anidada) la elimina.
export default function NotificationItem({
  notification: n,
  onOpen,
  onDelete,
}: Props) {
  const c = describeNotification(n);
  const Icon = c.icon;

  return (
    <div
      className={`group relative rounded-2xl border transition-colors hover:bg-base-content/5 ${
        n.read ? "border-base-content/5" : "border-primary/25 bg-primary/5"
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(n)}
        className="w-full flex items-start gap-3.5 p-4 pr-11 text-left"
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: `${c.accent}1a` }}
        >
          <Icon size={20} style={{ color: c.accent }} />
        </div>

        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex items-start gap-2">
            <p className="text-sm font-semibold leading-snug text-base-content">
              {c.title}
            </p>
            {!n.read && (
              <span className="mt-1.5 w-2 h-2 rounded-full bg-primary shrink-0" />
            )}
          </div>

          {c.lines.map((line, i) => (
            <p key={i} className="text-xs leading-relaxed text-base-content/60">
              {line}
            </p>
          ))}

          <div className="flex items-center justify-between gap-3 mt-1.5">
            <span className="text-[11px] text-base-content/40">
              {timeAgo(n.created_at)}
            </span>
            {c.cta && (
              <span
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold"
                style={{ color: c.accent }}
              >
                {c.cta}
                <ChevronRight size={12} />
              </span>
            )}
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onDelete(n.id)}
        aria-label="Eliminar notificación"
        className="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg flex items-center justify-center text-base-content/30 hover:text-base-content hover:bg-base-content/10 transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  );
}
