import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Send } from "lucide-react";
import { AGENT, PROBLEM_CHIPS } from "./constants";
import type { HelpChatState } from "./useHelpChat";

interface Props {
  chat: HelpChatState;
  /** La guía quiere revisar el borrador y enviarlo a coordinación. */
  onReview: () => void;
}

// Pantalla de chat con Nora: burbujas, aviso de "pasar a coordinación",
// sugerencias rápidas y caja de texto.
export default function HelpChat({ chat, onReview }: Props) {
  const { t } = useTranslation("support");
  const bottomRef = useRef<HTMLDivElement>(null);
  const {
    mode,
    bubbles,
    input,
    setInput,
    thinking,
    draft,
    aiDown,
    canEscalate,
    send,
  } = chat;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [bubbles, thinking]);

  const escalateText = draft
    ? mode === "suggestion"
      ? t("help.escalate.suggestionAsk")
      : t("help.escalate.incidentAsk")
    : aiDown
      ? t("help.escalate.aiDownAsk")
      : t("help.escalate.unresolvedAsk");

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 flex flex-col gap-2.5">
        {bubbles.map((b) => (
          <div
            key={b.id}
            className={`flex ${b.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={[
                "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
                b.role === "user"
                  ? "bg-gradient-to-br from-teal-500 to-emerald-500 text-white rounded-br-sm"
                  : b.notice
                    ? "bg-amber-50 text-amber-800 border border-amber-200 rounded-bl-sm"
                    : b.error
                      ? "bg-error/10 text-error rounded-bl-sm"
                      : "bg-base-200 rounded-bl-sm",
              ].join(" ")}
            >
              {b.content}
            </div>
          </div>
        ))}
        {thinking && (
          <div className="flex">
            <div className="bg-base-200 rounded-2xl rounded-bl-sm px-3 py-2 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-teal-500" />
              <span className="text-xs opacity-50">
                {t("help.chat.thinking", { agent: AGENT })}
              </span>
            </div>
          </div>
        )}

        {(draft || canEscalate || aiDown) && !thinking && (
          <div className="rounded-2xl border border-teal-500/30 bg-teal-500/5 p-3 flex flex-col gap-2">
            <span className="text-xs text-base-content/70">{escalateText}</span>
            <button
              onClick={onReview}
              className="btn btn-sm bg-gradient-to-r from-teal-500 to-emerald-500 text-white border-none"
            >
              {mode === "suggestion"
                ? t("help.escalate.suggestionBtn")
                : t("help.escalate.incidentBtn")}
            </button>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {bubbles.length <= 1 && mode === "problem" && !thinking && (
        <div className="flex flex-wrap gap-2 px-4 pb-2 shrink-0">
          {PROBLEM_CHIPS.map((key) => {
            const q = t(`help.chips.${key}`);
            return (
              <button
                key={key}
                onClick={() => send(q)}
                className="text-xs px-3 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-700 hover:bg-teal-500/20 transition-colors"
              >
                {q}
              </button>
            );
          })}
        </div>
      )}

      <div className="px-3 pb-3 pt-2 border-t border-base-content/5 flex gap-2 items-center shrink-0">
        <input
          value={input}
          maxLength={1000}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder={t("help.chat.placeholder")}
          className="flex-1 min-w-0 bg-base-200 text-sm rounded-full px-4 py-2.5 outline-none border border-base-content/5 focus:border-teal-400/50"
        />
        <button
          onClick={() => send()}
          disabled={!input.trim() || thinking}
          className="btn btn-circle btn-sm bg-gradient-to-br from-teal-500 to-emerald-500 text-white border-none disabled:opacity-30 shrink-0"
          aria-label={t("help.chat.send")}
        >
          <Send size={14} />
        </button>
      </div>
    </>
  );
}
