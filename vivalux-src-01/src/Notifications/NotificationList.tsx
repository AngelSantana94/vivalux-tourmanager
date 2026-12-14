import { Bell, CheckCheck, X } from "lucide-react";
import { useNotifications } from "./UseNotifications";
import { useNavigationIntent } from "./NavegationIntent";
import { targetFor } from "./NotificationContent";
import type { AppNotification } from "./Services/Notifications.adapter";
import NotificationItem from "./NotificationItem";

// ─── CABECERA (título + marcar todas + cerrar opcional) ──────────────────────
export function NotificationsHeader({ onClose }: { onClose?: () => void }) {
  const { unreadCount, markAllAsRead } = useNotifications();

  return (
    <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-base-content/5">
      <div className="flex items-center gap-2.5 min-w-0">
        <h2 className="font-bold text-base text-base-content">Notificaciones</h2>
        {unreadCount > 0 && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
            {unreadCount} {unreadCount === 1 ? "nueva" : "nuevas"}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => void markAllAsRead()}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg text-base-content/60 hover:text-base-content hover:bg-base-content/5 transition-colors disabled:opacity-30 disabled:pointer-events-none"
        >
          <CheckCheck size={14} />
          <span className="hidden sm:inline">Marcar todas</span>
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-base-content/40 hover:text-base-content hover:bg-base-content/5 transition-colors"
          >
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

// ─── LISTA ────────────────────────────────────────────────────────────────────
// `onAfterOpen` sirve para que el contenedor (popover / sheet) se cierre al
// tocar una notificación.
export default function NotificationList({
  onAfterOpen,
}: {
  onAfterOpen?: () => void;
}) {
  const { notifications, loading, error, markAsRead, deleteNotification, refresh } =
    useNotifications();
  const { go } = useNavigationIntent();

  const open = (n: AppNotification) => {
    if (!n.read) void markAsRead(n.id);
    const target = targetFor(n);
    if (target) go(target);
    onAfterOpen?.();
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-2.5 p-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl bg-base-content/5 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (error && notifications.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
        <p className="text-sm text-error">{error}</p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="btn btn-sm btn-ghost"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (notifications.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
        <div className="w-12 h-12 rounded-full bg-base-content/5 flex items-center justify-center text-base-content/40">
          <Bell size={22} />
        </div>
        <p className="text-sm font-semibold text-base-content">Todo al día</p>
        <p className="text-xs text-base-content/50">
          Aquí aparecerán tus avisos.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 p-3">
      {notifications.map((n) => (
        <NotificationItem
          key={n.id}
          notification={n}
          onOpen={open}
          onDelete={(id) => void deleteNotification(id)}
        />
      ))}
    </div>
  );
}