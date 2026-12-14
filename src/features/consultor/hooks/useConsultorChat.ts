import { useCallback, useEffect, useRef, useState } from "react";
import { runLookup } from "../lookups";
import { GREETING } from "../greeting";
import { buildModelHistory, fromStored, toPayload } from "../history";
import { parseReply } from "../parseReply";
import { buildSystemPrompt, LOOKUP_RESULTS_INTRO } from "../prompts";
import {
  appendMessage,
  createConversation,
  deleteConversation,
  listConversations,
  loadConversationMessages,
  type ConversationRow,
} from "../services/assistant.adapter";
import { callGemini } from "../services/consultor.adapter";
import type { Agenda, BillingRequest, GeminiTurn, Message } from "../types";

interface Options {
  userName: string;
  open: boolean;
  context: string;
  agenda: Agenda;
  contextReady: boolean;
}

// Conversación con Mila: mensajes, historial guardado en Supabase y envío
// (con la segunda vuelta cuando el modelo pide una consulta <lookup>).
export function useConsultorChat({
  userName,
  open,
  context,
  agenda,
  contextReady,
}: Options) {
  const greeting = useCallback(
    (): Message => ({ id: "0", role: "assistant", content: GREETING(userName) }),
    [userName],
  );
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: "0", role: "assistant", content: GREETING(userName) },
  ]);
  const [convId, setConvId] = useState<string | null>(null);
  const [convList, setConvList] = useState<ConversationRow[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState("Mila está pensando...");
  const bootedRef = useRef(false);

  // ── Historial persistente: al abrir Mila por primera vez se recupera la
  //    última conversación; las demás están en el botón de historial. ──────────
  const refreshConvList = useCallback(() => {
    listConversations()
      .then(setConvList)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!open || bootedRef.current) return;
    bootedRef.current = true;
    listConversations()
      .then(async (list) => {
        setConvList(list);
        if (!list.length) return;
        const msgs = await loadConversationMessages(list[0].id);
        if (!msgs.length) return;
        setConvId(list[0].id);
        setMessages([greeting(), ...msgs.map(fromStored)]);
      })
      .catch((e) => console.warn("historial de Mila no disponible:", e));
  }, [open, greeting]);

  const newConversation = () => {
    setConvId(null);
    setMessages([greeting()]);
    setHistoryOpen(false);
  };

  const openConversation = async (id: string) => {
    try {
      const msgs = await loadConversationMessages(id);
      setConvId(id);
      setMessages([greeting(), ...msgs.map(fromStored)]);
      setHistoryOpen(false);
    } catch (e) {
      console.warn("no se pudo abrir la conversación:", e);
    }
  };

  const removeConversation = async (id: string) => {
    try {
      await deleteConversation(id);
      setConvList((l) => l.filter((c) => c.id !== id));
      if (id === convId) newConversation();
    } catch (e) {
      console.warn("no se pudo borrar la conversación:", e);
    }
  };

  // ── Enviar mensaje ──────────────────────────────────────────────────────────
  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading || !contextReady) return;
    setInput("");

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content,
    };
    setMessages((prev) => [...prev, userMsg]);
    setStatusLabel("Mila está pensando...");
    setLoading(true);

    // Persistencia (si falla, Mila sigue funcionando sin historial)
    let cid = convId;
    try {
      if (!cid) {
        cid = await createConversation(content);
        setConvId(cid);
      }
      await appendMessage(cid, { role: "user", content });
    } catch (e) {
      console.warn("no se pudo guardar el mensaje:", e);
      cid = null;
    }

    try {
      const history = buildModelHistory(messages, content);
      const system = buildSystemPrompt(context);

      const reply = await callGemini(history, system);
      let parsed = parseReply(reply, agenda);
      const lookupCards: BillingRequest[] = [];

      // Consultas bajo demanda: la app las ejecuta con las reglas vigentes y
      // Mila redacta la respuesta final con los resultados (segunda llamada).
      if (parsed.lookups.length) {
        setStatusLabel("Mila está consultando los datos...");
        const results = await Promise.all(
          parsed.lookups.map((l) => runLookup(l, agenda)),
        );
        parsed.lookups.forEach((l, i) => {
          if (l.type === "billing" && !results[i].error) {
            lookupCards.push({ from: l.from, to: l.to, guideId: l.guideId });
          }
        });

        const followUp: GeminiTurn[] = [
          ...history,
          { role: "model", parts: [{ text: reply }] },
          {
            role: "user",
            parts: [{ text: LOOKUP_RESULTS_INTRO + JSON.stringify(results) }],
          },
        ];
        setStatusLabel("Mila está pensando...");
        parsed = parseReply(await callGemini(followUp, system), agenda);
      }

      const { clean, tourIds, guideIds, assigns } = parsed;
      const billings = [...parsed.billings, ...lookupCards].slice(0, 2);

      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: clean,
        tourIds: tourIds.length ? tourIds : undefined,
        guideIds: guideIds.length ? guideIds : undefined,
        assigns: assigns.length ? assigns : undefined,
        billings: billings.length ? billings : undefined,
      };
      setMessages((prev) => [...prev, botMsg]);
      if (cid) {
        appendMessage(cid, {
          role: "assistant",
          content: clean,
          payload: toPayload(botMsg),
        })
          .then(refreshConvList)
          .catch((e) => console.warn("no se pudo guardar la respuesta:", e));
      }
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: `Error al contactar con Gemini: ${(e as Error).message}`,
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return {
    messages,
    convId,
    convList,
    historyOpen,
    setHistoryOpen,
    input,
    setInput,
    loading,
    statusLabel,
    refreshConvList,
    newConversation,
    openConversation,
    removeConversation,
    send,
  };
}
