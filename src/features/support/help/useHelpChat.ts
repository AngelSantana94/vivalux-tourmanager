import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AGENT } from "./constants";
import {
  askGuideAssistant,
  isAssistantUnavailable,
  type AgentMessage,
  type AgentTicketDraft,
} from "../services/support.adapter";

export type HelpMode = "problem" | "suggestion";

export interface ChatBubble extends AgentMessage {
  id: string;
  error?: boolean; // los "error" nunca se mandan al modelo ni al resumen del ticket
  notice?: boolean; // aviso de la propia app (no es de la IA)
}

// Conversación de Nora con la guía. NO accede a la base de datos: la IA solo
// conversa (edge guide-assistant). El ticket lo crea TicketForm.
export function useHelpChat() {
  const { t } = useTranslation("support");
  const [mode, setMode] = useState<HelpMode>("problem");
  const [bubbles, setBubbles] = useState<ChatBubble[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState<AgentTicketDraft | null>(null);
  const [aiDown, setAiDown] = useState(false);

  const start = (m: HelpMode) => {
    setMode(m);
    setDraft(null);
    setAiDown(false);
    setBubbles([
      {
        id: "hi",
        role: "assistant",
        content:
          m === "problem"
            ? t("help.chat.greetingProblem", { agent: AGENT })
            : t("help.chat.greetingSuggestion", { agent: AGENT }),
      },
    ]);
  };

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || thinking) return;
    setInput("");
    const next: ChatBubble[] = [
      ...bubbles,
      { id: `u${Date.now()}`, role: "user", content },
    ];
    setBubbles(next);
    setThinking(true);
    try {
      // el saludo local no se manda; solo los turnos reales
      const history: AgentMessage[] = next
        .filter((b) => b.id !== "hi" && !b.error)
        .map(({ role, content }) => ({ role, content }));
      const r = await askGuideAssistant(mode, history);
      setBubbles((p) => [
        ...p,
        { id: `a${Date.now()}`, role: "assistant", content: r.reply },
      ]);
      if (r.action !== "none" && r.ticket) setDraft(r.ticket);
    } catch (e) {
      if (isAssistantUnavailable(e)) {
        // Sin IA: un único aviso y se ofrece el formulario directamente.
        setAiDown(true);
        setBubbles((p) =>
          p[p.length - 1]?.notice
            ? p
            : [
                ...p,
                {
                  id: `n${Date.now()}`,
                  role: "assistant",
                  content: t("help.chat.aiDown"),
                  error: true,
                  notice: true,
                },
              ],
        );
      } else {
        // Errores propios (p. ej. "vas muy rápido"): mensaje corto sin detalles
        const msg = (e as Error).message;
        setBubbles((p) => [
          ...p,
          {
            id: `e${Date.now()}`,
            role: "assistant",
            content:
              msg && !/^(Edge|Functions|Failed|TypeError)/i.test(msg)
                ? msg
                : t("help.chat.genericError"),
            error: true,
          },
        ]);
      }
    } finally {
      setThinking(false);
    }
  };

  const userTurns = bubbles.filter((b) => b.role === "user").length;
  const canEscalate = mode === "suggestion" ? userTurns >= 1 : userTurns >= 2;

  // Resumen que ve coordinación junto al ticket. Va en español a propósito:
  // es un dato para coordinación, no texto de pantalla de la guía.
  const summary = useMemo(
    () =>
      bubbles
        .filter((b) => b.id !== "hi" && !b.error)
        .slice(-8)
        .map((b) => `${b.role === "user" ? "Guía" : AGENT}: ${b.content}`)
        .join("\n")
        .slice(0, 3800),
    [bubbles],
  );

  // Si la IA no propuso borrador (o no hay IA), se monta uno con lo que dijo
  // la guía. Asunto genérico en español, por la misma razón que el resumen.
  const prepareDraft = () => {
    if (draft) return;
    const said = bubbles
      .filter((b) => b.role === "user")
      .map((b) => b.content)
      .join("\n");
    const first = bubbles.find((b) => b.role === "user")?.content ?? "";
    setDraft({
      subject:
        first.slice(0, 80) ||
        (mode === "suggestion" ? "Sugerencia" : "Incidencia"),
      description: said,
      category: "otro",
      priority: "normal",
    });
  };

  return {
    mode,
    bubbles,
    input,
    setInput,
    thinking,
    draft,
    aiDown,
    canEscalate,
    summary,
    start,
    send,
    prepareDraft,
  };
}

export type HelpChatState = ReturnType<typeof useHelpChat>;
