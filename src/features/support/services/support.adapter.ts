import { supabase } from "../../../lib/supabaseClient";
import type { Database } from "../../../types/database.types";

export const BUCKET = "support-attachments";
export const MAX_PHOTOS = 4;

export type TicketKind = "incident" | "suggestion";
export type TicketCategory = "tour" | "app" | "pagos" | "cuenta" | "otro";
export type TicketPriority = "normal" | "urgent";
export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";

export const TICKET_KINDS: TicketKind[] = ["incident", "suggestion"];
export const TICKET_CATEGORIES: TicketCategory[] = [
  "tour",
  "app",
  "pagos",
  "cuenta",
  "otro",
];
export const TICKET_STATUSES: TicketStatus[] = [
  "open",
  "in_progress",
  "resolved",
  "closed",
];

export interface SupportTicket {
  id: string;
  number: number;
  guide_id: string;
  kind: TicketKind;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  subject: string;
  description: string;
  tour_id: string | null;
  photos: string[];
  chat_summary: string | null;
  admin_reply: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  guide?: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
  } | null;
  tour?: {
    id: string;
    date: string;
    tour_type: string | null;
    service_id: string | null;
  } | null;
}

// Errores propios del módulo. La UI los traduce con `errors.<code>` (namespace
// "support"); así el adapter no lleva texto de pantalla.
export type SupportErrorCode = "bad_format" | "photo_failed" | "no_session";
export class SupportError extends Error {
  readonly code: SupportErrorCode;
  constructor(code: SupportErrorCode) {
    super(code);
    this.code = code;
  }
}

// ─── AGENTE DE AYUDA (no toca la BD: solo conversa) ───────────────────────────
export interface AgentMessage {
  role: "user" | "assistant";
  content: string;
}
export interface AgentTicketDraft {
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
}
export interface AgentReply {
  agent: string;
  reply: string;
  action: "none" | "offer_ticket" | "offer_suggestion";
  ticket: AgentTicketDraft | null;
}

// Se lanza cuando la IA no responde (cuota agotada, 503, edge caída...). La UI
// lo trata como "modo prueba agotado" y deja enviar el ticket sin IA.
export class AssistantUnavailableError extends Error {
  readonly unavailable = true;
  constructor() {
    super("assistant_unavailable");
  }
}
export const isAssistantUnavailable = (e: unknown): boolean =>
  !!(e as { unavailable?: boolean } | null)?.unavailable;

export async function askGuideAssistant(
  mode: "problem" | "suggestion",
  messages: AgentMessage[],
): Promise<AgentReply> {
  const { data, error } = await supabase.functions.invoke("guide-assistant", {
    body: { mode, messages },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const status: number | undefined = ctx?.status;
    // Sin conexión con la función, no desplegada (404) o caída (5xx)
    if (status === undefined || status === 404 || status >= 500) {
      throw new AssistantUnavailableError();
    }
    let detail = error.message;
    try {
      const j = await ctx?.json();
      detail = j?.error ?? detail;
    } catch {
      /* se queda el mensaje genérico */
    }
    throw new Error(detail);
  }
  if (data?.unavailable) throw new AssistantUnavailableError();
  if (data?.error) throw new Error(String(data.error));
  return data as AgentReply;
}

// ─── FOTOS ────────────────────────────────────────────────────────────────────
// Reduce a 1600 px y JPEG 0.8 antes de subir (fotos de móvil pesan 5-10 MB).
export async function compressImage(file: File): Promise<Blob> {
  if (
    !/^image\/(jpeg|png|webp)$/.test(file.type) &&
    !/\.(jpe?g|png|webp)$/i.test(file.name)
  ) {
    // HEIC u otros: el navegador suele convertirlos al elegir desde la galería.
    throw new SupportError("bad_format");
  }
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob: Blob | null = await new Promise((res) =>
    canvas.toBlob(res, "image/jpeg", 0.8),
  );
  if (!blob) throw new SupportError("photo_failed");
  return blob;
}

export async function uploadTicketPhoto(file: File): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new SupportError("no_session");
  const blob = await compressImage(file);
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw error;
  return path;
}

export async function removeUploadedPhoto(path: string): Promise<void> {
  // Solo admin puede borrar en el bucket (política); la guía deja el huérfano.
  await supabase.storage
    .from(BUCKET)
    .remove([path])
    .catch(() => {});
}

export async function signedPhotoUrls(
  paths: string[],
): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, 60 * 30);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const r of data ?? []) if (r.path && r.signedUrl) out[r.path] = r.signedUrl;
  return out;
}

// ─── TICKETS (guía) ───────────────────────────────────────────────────────────
export interface NewTicket {
  kind: TicketKind;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  tourId?: string | null;
  photos?: string[];
  chatSummary?: string | null;
}

export async function createTicket(t: NewTicket): Promise<string> {
  const { data, error } = await supabase.rpc("create_support_ticket", {
    p_kind: t.kind,
    p_subject: t.subject,
    p_description: t.description,
    p_category: t.category,
    p_priority: t.priority,
    p_tour_id: t.tourId ?? undefined,
    p_photos: t.photos ?? [],
    p_chat_summary: t.chatSummary ?? undefined,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchMyTickets(): Promise<SupportTicket[]> {
  const { data, error } = await supabase
    .from("support_tickets")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as unknown as SupportTicket[];
}

// ─── TICKETS (admin) ──────────────────────────────────────────────────────────
export async function fetchAllTickets(): Promise<SupportTicket[]> {
  const { data, error } = await supabase
    .from("support_tickets")
    .select(
      "*, guide:guides(id, name, phone, email), tour:tours(id, date, tour_type, service_id)",
    )
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []) as unknown as SupportTicket[];
}

type TicketUpdate = Database["public"]["Tables"]["support_tickets"]["Update"];

export async function updateTicket(
  id: string,
  patch: Partial<
    Pick<SupportTicket, "status" | "priority" | "admin_reply" | "category">
  >,
): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  const body: TicketUpdate = { ...patch };
  if (patch.status === "resolved" || patch.status === "closed") {
    body.resolved_by = u.user?.id ?? null;
  }
  const { error } = await supabase
    .from("support_tickets")
    .update(body)
    .eq("id", id);
  if (error) throw error;
}

export async function fetchOpenTicketsCount(): Promise<number> {
  const { data, error } = await supabase.rpc("open_support_tickets_count");
  if (error) return 0;
  return Number(data ?? 0);
}

export function subscribeTickets(onChange: () => void): () => void {
  const ch = supabase
    .channel(`support_tickets_${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "support_tickets" },
      onChange,
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(ch);
  };
}
