/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "../lib/supabaseClient";
import {
  deleteNotificationById,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
  type AppNotification,
} from "./Services/Notifications.adapter";

export type { AppNotification, NotifType } from "./Services/Notifications.adapter";

interface NotificationsValue {
  notifications: AppNotification[];
  loading: boolean;
  error: string | null;
  unreadCount: number;
  refresh: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
}

const NotificationsContext = createContext<NotificationsValue | null>(null);

const byNewest = (a: AppNotification, b: AppNotification) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

// Un único proveedor para toda la app: una sola carga y una sola suscripción
// en tiempo real, compartidas por la campana, el menú móvil y la vista.
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quién está logueado (el uid de auth es contra lo que compara la RLS).
  useEffect(() => {
    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setUserId(data.session?.user.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const rows = await fetchNotifications();
      setNotifications(rows);
      setError(null);
    } catch (err) {
      console.error("Error cargando notificaciones:", err);
      setError(
        err instanceof Error ? err.message : "No se pudieron cargar las notificaciones.",
      );
    }
  }, []);

  // Carga inicial + tiempo real.
  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    refresh().finally(() => {
      if (!cancelled) setLoading(false);
    });

    const unsubscribe = subscribeToNotifications(userId, (n) => {
      setNotifications((prev) =>
        [n, ...prev.filter((x) => x.id !== n.id)].sort(byNewest),
      );
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userId, refresh]);

  // En móvil el tiempo real se puede perder con la app en segundo plano:
  // al volver a primer plano se recarga.
  useEffect(() => {
    if (!userId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId, refresh]);

  const markAsRead = useCallback(
    async (id: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
      );
      try {
        await markNotificationRead(id);
      } catch (err) {
        console.error(err);
        void refresh();
      }
    },
    [refresh],
  );

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await markAllNotificationsRead();
    } catch (err) {
      console.error(err);
      void refresh();
    }
  }, [refresh]);

  const deleteNotification = useCallback(
    async (id: string) => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      try {
        await deleteNotificationById(id);
      } catch (err) {
        console.error(err);
        void refresh();
      }
    },
    [refresh],
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const value = useMemo<NotificationsValue>(
    () => ({
      notifications,
      loading,
      error,
      unreadCount,
      refresh,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    }),
    [
      notifications,
      loading,
      error,
      unreadCount,
      refresh,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    ],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error("useNotifications debe usarse dentro de <NotificationsProvider>");
  }
  return ctx;
}