import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Bell } from "lucide-react";
import { useNotifications } from "./useNotifications";
import NotificationList, { NotificationsHeader } from "./NotificationList";
import { PANEL_SURFACE } from "./NotificationContent";

interface Props {
  isActive: boolean;
  onClick: () => void;
}

// Pestaña "Avisos" de la barra inferior + bottom sheet con las notificaciones.
export default function NotificationsMobile({ isActive, onClick }: Props) {
  const { unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);

  const handleClick = () => {
    onClick();
    setOpen(true);
  };

  return (
    <>
      <button
        onClick={handleClick}
        className="flex flex-col items-center justify-center gap-1 flex-1 h-full active:scale-90 transition-transform"
      >
        <div
          className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl transition-colors ${isActive ? "bg-primary/10" : ""}`}
        >
          <div className="relative">
            <Bell
              size={22}
              strokeWidth={isActive ? 2.5 : 1.8}
              className={
                isActive ? "text-primary" : "text-base-content opacity-40"
              }
            />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[1rem] h-4 px-1 rounded-full bg-error text-error-content text-[9px] font-bold leading-none flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </div>
          <span
            className={`text-[10px] font-medium ${isActive ? "text-primary" : "text-base-content opacity-40"}`}
          >
            Avisos
          </span>
        </div>
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 flex flex-col justify-end"
            style={{ zIndex: 99999 }}
          >
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={close}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 25 }}
              className={`relative ${PANEL_SURFACE} rounded-t-3xl shadow-2xl flex flex-col max-h-[85dvh]`}
              style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
            >
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-12 h-1.5 rounded-full bg-base-content/20" />
              </div>
              <NotificationsHeader onClose={close} />
              <div className="overflow-y-auto overscroll-contain">
                <NotificationList onAfterOpen={close} />
              </div>
            </motion.div>
          </div>,
          document.body,
        )}
    </>
  );
}