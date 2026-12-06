import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Bell } from "lucide-react";
import { useNotifications } from "./UseNotifications";
import NotificationList, { NotificationsHeader } from "./NotificationList";
import { PANEL_SURFACE } from "./NotificationContent";

function useIsDesktop(): boolean {
  const query = "(min-width: 1024px)";
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return isDesktop;
}

export default function NotificationBell() {
  const { unreadCount } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const isDesktop = useIsDesktop();

  const close = () => setIsOpen(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen]);

  const panel: ReactNode = (
    <div
      className={`${PANEL_SURFACE} border border-base-content/10 shadow-2xl rounded-3xl overflow-hidden flex flex-col`}
    >
      <NotificationsHeader onClose={close} />
      <div className="overflow-y-auto overscroll-contain max-h-[calc(100dvh-9rem)] lg:max-h-[28rem]">
        <NotificationList onAfterOpen={close} />
      </div>
    </div>
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="btn btn-ghost btn-circle btn-sm relative text-base-content/70 hover:text-base-content"
        aria-label="Notificaciones"
        aria-expanded={isOpen}
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-error text-error-content text-[10px] font-bold leading-none flex items-center justify-center ring-2 ring-base-100">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen &&
        (isDesktop ? (
          <>
            <div className="fixed inset-0 z-40" onClick={close} />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.15 }}
              className="absolute right-0 top-full mt-2 w-[26rem] z-50 origin-top-right"
            >
              {panel}
            </motion.div>
          </>
        ) : (
          // Móvil: portal a <body> y posición fija con margen a ambos lados.
          // Así no depende de dónde esté la campana en la cabecera (ni del
          // scale-110 de su contenedor) y nunca se corta por la esquina.
          createPortal(
            <>
              <div
                className="fixed inset-0 bg-black/40"
                style={{ zIndex: 99998 }}
                onClick={close}
              />
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed left-3 right-3 top-16"
                style={{ zIndex: 99999 }}
              >
                {panel}
              </motion.div>
            </>,
            document.body,
          )
        ))}
    </div>
  );
}
