import { supabase } from "../../lib/supabaseClient";

// ─── TIPOS ────────────────────────────────────────────────────────────────────
export type NotifType =
  | "assignment_new" // al guía: le han asignado un tour
  | "assignment_removed" // al guía: le han quitado un tour
  | "assignment_accepted" // al admin: un guía aceptó
  | "assignment_rejected" // al admin: un guía rechazó
  | "availability_sent" // al admin: un guía mandó disponibilidad
  | "tour_no_guide" // al admin: un tour a 72 h o menos sin ningún guía
  | "tour_accept_reminder" // al guía: tiene un tour a ≤ 48 h sin aceptar
  | "tour_contact_reminder" // al guía: tour aceptado a 1-2 días, debe contactar
  | "support_ticket" // al admin: una guía abrió un ticket
  | "ticket_update"; // al guía: coordinación respondió o cambió el estado de su ticket

// Lo que rellenan los triggers de la BD (ver notifications.sql).
export interface NotificationData {
  tour_date?: string | null; // YYYY-MM-DD
  tour_type?: string | null;
  start_time?: string | null; // HH:MM
  service_id?: string | null;
  slot?: string | null; // guide_lead_id | backup_1_id | ...
  guide_name?: string | null;
  available?: number;
  blocked?: number;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  // tickets de soporte
  ticket_id?: string;
  subject?: string;
  kind?: "incident" | "suggestion";
  priority?: "normal" | "urgent";
  status?: "open" | "in_progress" | "resolved" | "closed";
  has_reply?: boolean;
}

// (No se llama `Notification` para no chocar con el tipo global del navegador.)
export interface AppNotification {
  id: string;
  type: NotifType;
  tour_id: string | null;
  guide_id: string | null;
  data: NotificationData;
  read: boolean;
  created_at: string;
}

const COLUMNS = "id, type, tour_id, guide_id, data, read, created_at";
const LIMIT = 50;

// La tabla `notifications` todavía no está en database.types.ts. Cuando
// regeneres los tipos puedes sustituir `db` por `supabase` directamente.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

// ─── LECTURA / ACCIONES ───────────────────────────────────────────────────────
// La RLS ya limita todo a las filas del usuario actual.
export async function fetchNotifications(): Promise<AppNotification[]> {
  const { data, error } = await db
    .from("notifications")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    .limit(LIMIT);

  if (error) throw new Error(`Error obteniendo notificaciones: ${error.message}`);
  return (data ?? []) as AppNotification[];
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await db
    .from("notifications")
    .update({ read: true })
    .eq("id", id);
  if (error) throw new Error(`Error marcando como leída: ${error.message}`);
}

export async function markAllNotificationsRead(): Promise<void> {
  const { error } = await db
    .from("notifications")
    .update({ read: true })
    .eq("read", false);
  if (error) throw new Error(`Error marcando todas como leídas: ${error.message}`);
}

export async function deleteNotificationById(id: string): Promise<void> {
  const { error } = await db.from("notifications").delete().eq("id", id);
  if (error) throw new Error(`Error eliminando notificación: ${error.message}`);
}

// ─── TIEMPO REAL ──────────────────────────────────────────────────────────────
// Escucha INSERT y UPDATE de las filas del usuario. (DELETE no se escucha: el
// borrado ya se refleja al instante en la UI que lo provoca.)
export function subscribeToNotifications(
  userId: string,
  onChange: (n: AppNotification) => void,
): () => void {
  const filter = `user_id=eq.${userId}`;

  const channel = supabase
    .channel(`notifications:${userId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "notifications", filter },
      (payload) => onChange(payload.new as unknown as AppNotification),
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "notifications", filter },
      (payload) => onChange(payload.new as unknown as AppNotification),
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}