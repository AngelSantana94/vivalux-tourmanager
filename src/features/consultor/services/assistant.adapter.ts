import { supabase } from "../../../lib/supabaseClient";
import type { Json } from "../../../types/database.types";

// Historial de conversaciones de Mila (tablas assistant_conversations y
// assistant_messages, por usuaria, con su RLS) y el contexto extra que se le
// pasa al modelo. Antes vivía en Support/Services; es de Mila, no de soporte.

export interface StoredMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  payload: Record<string, unknown>;
  is_error: boolean;
  created_at: string;
}
export interface ConversationRow {
  id: string;
  title: string;
  updated_at: string;
}

export async function listConversations(): Promise<ConversationRow[]> {
  const { data, error } = await supabase
    .from("assistant_conversations")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  return data ?? [];
}

export async function createConversation(title: string): Promise<string> {
  const { data, error } = await supabase
    .from("assistant_conversations")
    .insert({ title: title.slice(0, 80) })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

export async function loadConversationMessages(
  id: string,
): Promise<StoredMessage[]> {
  const { data, error } = await supabase
    .from("assistant_messages")
    .select("id, role, content, payload, is_error, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  // En la BD `role` es string y `payload` es Json; aquí se afinan.
  return (data ?? []) as unknown as StoredMessage[];
}

export async function appendMessage(
  conversationId: string,
  m: {
    role: "user" | "assistant";
    content: string;
    payload?: Record<string, unknown>;
    isError?: boolean;
  },
): Promise<string> {
  const { data, error } = await supabase
    .from("assistant_messages")
    .insert({
      conversation_id: conversationId,
      role: m.role,
      content: m.content,
      payload: (m.payload ?? {}) as Json,
      is_error: !!m.isError,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

export async function deleteConversation(id: string): Promise<void> {
  const { error } = await supabase
    .from("assistant_conversations")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

// ─── Contexto extra para Mila (todo bajo la sesión de la admin, con su RLS) ───
export interface AssistantExtras {
  tickets_abiertos: unknown[];
  sin_confirmar: unknown[];
  vacaciones: unknown[];
  comentarios_guias: unknown[];
}

interface TicketRow {
  number: number;
  kind: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  created_at: string;
  guide_id: string;
}
interface AssignmentRow {
  tour_id: string;
  guide_id: string;
  slot: string;
  status: string;
}
interface VacationRow {
  guide_id: string;
  start_date: string;
  end_date: string;
  status: string | null;
}
interface CommentRow {
  tour_id: string;
  guide_id: string;
  comment: string;
}

// Filas de una consulta que puede haber fallado: si falló, lista vacía.
function rows<T>(r: PromiseSettledResult<unknown>): T[] {
  if (r.status !== "fulfilled") return [];
  const v = r.value as { data?: T[] | null; error?: unknown } | null;
  return v?.error ? [] : (v?.data ?? []);
}

export async function fetchAssistantExtras(
  startISO: string,
  endISO: string,
  tourIds: string[],
  tourLabel: Map<string, { fecha: string; tour: string }>,
  guideName: Map<string, string>,
): Promise<AssistantExtras> {
  const [tk, asg, vac, com] = await Promise.allSettled([
    supabase
      .from("support_tickets")
      .select(
        "number, kind, category, priority, status, subject, created_at, guide_id",
      )
      .in("status", ["open", "in_progress"])
      .order("created_at", { ascending: false })
      .limit(25),
    tourIds.length
      ? supabase
          .from("tour_assignments")
          .select("tour_id, guide_id, slot, status, invite_sent_at")
          .in("tour_id", tourIds.slice(0, 400))
          .in("status", ["pending", "rejected"])
      : Promise.resolve({ data: [] }),
    supabase
      .from("guide_vacations")
      .select("guide_id, start_date, end_date, status")
      .lte("start_date", endISO)
      .gte("end_date", startISO),
    tourIds.length
      ? supabase
          .from("tour_guide_comments")
          .select("tour_id, guide_id, comment, created_at")
          .in("tour_id", tourIds.slice(0, 400))
          .order("created_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
  ]);
  const gname = (id: string) => guideName.get(id) ?? "guía desconocido";

  return {
    tickets_abiertos: rows<TicketRow>(tk).map((t) => ({
      n: t.number,
      tipo: t.kind === "suggestion" ? "sugerencia" : "incidencia",
      categoria: t.category,
      prioridad: t.priority,
      estado: t.status === "open" ? "abierto" : "en curso",
      asunto: t.subject,
      guia: gname(t.guide_id),
      creado: String(t.created_at).slice(0, 10),
    })),
    sin_confirmar: rows<AssignmentRow>(asg).map((a) => ({
      tour_id: a.tour_id,
      tour: tourLabel.get(a.tour_id)?.tour ?? null,
      fecha: tourLabel.get(a.tour_id)?.fecha ?? null,
      guia: gname(a.guide_id),
      puesto: a.slot,
      estado: a.status === "pending" ? "sin responder" : "rechazado",
    })),
    vacaciones: rows<VacationRow>(vac).map((v) => ({
      guia: gname(v.guide_id),
      desde: v.start_date,
      hasta: v.end_date,
      estado: v.status,
    })),
    comentarios_guias: rows<CommentRow>(com).map((c) => ({
      tour_id: c.tour_id,
      tour: tourLabel.get(c.tour_id)?.tour ?? null,
      fecha: tourLabel.get(c.tour_id)?.fecha ?? null,
      guia: gname(c.guide_id),
      comentario: String(c.comment).slice(0, 300),
    })),
  };
}
