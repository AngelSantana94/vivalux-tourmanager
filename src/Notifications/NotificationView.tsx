import NotificationList, { NotificationsHeader } from "./NotificationList";
import { PANEL_SURFACE } from "./NotificationContent";

// Vista a página completa (por si la enlazas como una sección más).
export default function NotificationView() {
  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-5 pb-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-base-content">
          Notificaciones
        </h1>
        <p className="text-xs text-base-content/40 mt-0.5">
          Avisos de tus tours y de tu disponibilidad
        </p>
      </div>

      <div
        className={`${PANEL_SURFACE} border border-base-content/10 rounded-3xl overflow-hidden shadow-sm`}
      >
        <NotificationsHeader />
        <NotificationList />
      </div>
    </div>
  );
}