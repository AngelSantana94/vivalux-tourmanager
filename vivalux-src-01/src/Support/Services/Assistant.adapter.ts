import { supabase } from "../../lib/supabaseClient";

// Tablas nuevas aún sin tipos generados (ver nota en Support.adapter.ts).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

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
  const { data, error } = await db
    .from("assistant_conversations")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  return (data ?? []) as ConversationRow[];
}

export async function createConversation(title: string): Promise<string> {
  const { data, error } = await db
    .from("assistant_conversations")
    .insert({ title: title.slice(0, 80) })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function loadConversationMessages(id: string): Promise<StoredMessage[]> {
  const { data, error } = await db
    .from("assistant_messages")
    .select("id, role, content, payload, is_error, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as StoredMessage[];
}

export async function appendMessage(
  conversationId: string,
  m: { role: "user" | "assistant"; content: string; payload?: Record<string, unknown>; isError?: boolean },
): Promise<string> {
  const { data, error } = await db
    .from("assistant_messages")
    .insert({
      conversation_id: conversationId,
      role: m.role,
      content: m.content,
      payload: m.payload ?? {},
      is_error: !!m.isError,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function deleteConversation(id: string): Promise<void> {
  const { error } = await db.from("assistant_conversations").delete().eq("id", id);
  if (error) throw error;
}

// ─── Contexto extra para Mila (todo bajo la sesión de la admin, con su RLS) ───
export interface AssistantExtras {
  tickets_abiertos: unknown[];
  sin_confirmar: unknown[];
  vacaciones: unknown[];
  comentarios_guias: unknown[];
}

export async function fetchAssistantExtras(
  startISO: string,
  endISO: string,
  tourIds: string[],
  tourLabel: Map<string, { fecha: string; tour: string }>,
  guideName: Map<string, string>,
): Promise<AssistantExtras> {
  const [tk, asg, vac, com] = await Promise.allSettled([
    db
      .from("support_tickets")
      .select("number, kind, category, priority, status, subject, created_at, guide_id")
      .in("status", ["open", "in_progress"])
      .order("created_at", { ascending: false })
      .limit(25),
    tourIds.length
      ? db
          .from("tour_assignments")
          .select("tour_id, guide_id, slot, status, invite_sent_at")
          .in("tour_id", tourIds.slice(0, 400))
          .in("status", ["pending", "rejected"])
      : Promise.resolve({ data: [] }),
    db
      .from("guide_vacations")
      .select("guide_id, start_date, end_date, status")
      .lte("start_date", endISO)
      .gte("end_date", startISO),
    tourIds.length
      ? db
          .from("tour_guide_comments")
          .select("tour_id, guide_id, comment, created_at")
          .in("tour_id", tourIds.slice(0, 400))
          .order("created_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
  ]);
  const rows = (r: PromiseSettledResult<any>) =>
    r.status === "fulfilled" && !r.value?.error ? (r.value?.data ?? []) : [];
  const gname = (id: string) => guideName.get(id) ?? "guía desconocido";

  return {
    tickets_abiertos: rows(tk).map((t: any) => ({
      n: t.number,
      tipo: t.kind === "suggestion" ? "sugerencia" : "incidencia",
      categoria: t.category,
      prioridad: t.priority,
      estado: t.status === "open" ? "abierto" : "en curso",
      asunto: t.subject,
      guia: gname(t.guide_id),
      creado: String(t.created_at).slice(0, 10),
    })),
    sin_confirmar: rows(asg).map((a: any) => ({
      tour_id: a.tour_id,
      tour: tourLabel.get(a.tour_id)?.tour ?? null,
      fecha: tourLabel.get(a.tour_id)?.fecha ?? null,
      guia: gname(a.guide_id),
      puesto: a.slot,
      estado: a.status === "pending" ? "sin responder" : "rechazado",
    })),
    vacaciones: rows(vac).map((v: any) => ({
      guia: gname(v.guide_id),
      desde: v.start_date,
      hasta: v.end_date,
      estado: v.status,
    })),
    comentarios_guias: rows(com).map((c: any) => ({
      tour_id: c.tour_id,
      tour: tourLabel.get(c.tour_id)?.tour ?? null,
      fecha: tourLabel.get(c.tour_id)?.fecha ?? null,
      guia: gname(c.guide_id),
      comentario: String(c.comment).slice(0, 300),
    })),
  };
}