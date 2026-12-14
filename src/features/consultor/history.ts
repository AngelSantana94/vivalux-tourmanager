import { billingRange } from "./billingData";
import { MODEL_HISTORY_LIMIT } from "./constants";
import type { StoredMessage } from "./services/assistant.adapter";
import type { GeminiTurn, Message } from "./types";

// Historial guardado en Supabase (por usuaria; ver assistant_conversations).

export function fromStored(m: StoredMessage): Message {
  const p = (m.payload ?? {}) as Partial<Message>;
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    tourIds: p.tourIds,
    guideIds: p.guideIds,
    assigns: p.assigns,
    billings: p.billings,
    error: m.is_error || undefined,
  };
}

// Lo que se guarda aparte del texto: las tarjetas del mensaje.
export function toPayload(
  m: Pick<Message, "tourIds" | "guideIds" | "assigns" | "billings">,
) {
  const out: Record<string, unknown> = {};
  if (m.tourIds) out.tourIds = m.tourIds;
  if (m.guideIds) out.guideIds = m.guideIds;
  if (m.assigns) out.assigns = m.assigns;
  if (m.billings) out.billings = m.billings;
  return out;
}

// Turnos que se mandan al modelo: sin el saludo (id "0") ni los errores
// (Gemini exige empezar por "user"), solo los últimos, y con las tarjetas de
// cada respuesta convertidas otra vez en etiquetas para que Mila recuerde qué
// enseñó.
export function buildModelHistory(
  messages: Message[],
  newUserText: string,
): GeminiTurn[] {
  const history: GeminiTurn[] = messages
    .filter((m) => m.role !== "system" && m.id !== "0" && !m.error)
    .slice(-MODEL_HISTORY_LIMIT)
    .map((m) => {
      let t = m.content;
      if (m.tourIds?.length) t += `\n<tours>${m.tourIds.join(",")}</tours>`;
      if (m.guideIds?.length) t += `\n<guides>${m.guideIds.join(",")}</guides>`;
      if (m.billings?.length)
        t += `\n${m.billings
          .map((b) => {
            if (b.month) {
              return `<billing month="${b.month}"${b.guideId ? ` guide="${b.guideId}"` : ""}/>`;
            }
            const r = billingRange(b);
            return `(se mostró el extracto de facturación del ${r.from} al ${r.to}${b.guideId ? ` del guía ${b.guideId}` : ""})`;
          })
          .join("")}`;
      if (m.assigns?.length)
        t += `\n(se mostró un selector de asignación para el tour ${m.assigns
          .map((a) => a.tourId)
          .join(", ")})`;
      return {
        role: (m.role === "user" ? "user" : "model") as "user" | "model",
        parts: [{ text: t }],
      };
    });
  history.push({ role: "user", parts: [{ text: newUserText }] });
  return history;
}
