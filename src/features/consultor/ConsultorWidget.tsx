import { useEffect, useMemo, useRef, useState } from "react";
import {
  History,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Plus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { Profile } from "../auth";
import { QUICK_SUGGESTIONS } from "./constants";
import HistoryPanel from "./components/HistoryPanel";
import MessageBubble from "./components/MessageBubble";
import { useConsultorChat } from "./hooks/useConsultorChat";
import { useConsultorContext } from "./hooks/useConsultorContext";
import { useTouchDrag } from "./hooks/useTouchDrag";
import { useVoiceInput } from "./hooks/useVoiceInput";

const HEADER_BTN =
  "btn btn-ghost btn-circle btn-xs text-white/70 hover:text-white hover:bg-white/10";

// Mila, la consultora IA de coordinación: botón flotante + panel de chat.
// Quién la ve (solo admin) lo decide layout/Assistants.tsx.
export default function ConsultorWidget({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const { context, agenda, contextReady, onChanged } =
    useConsultorContext(open);
  const chat = useConsultorChat({
    userName: profile.name,
    open,
    context,
    agenda,
    contextReady,
  });
  const voice = useVoiceInput((text) => chat.setInput((prev) => prev + text));
  const drag = useTouchDrag();

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const eventsById = useMemo(
    () => new Map(agenda.events.map((e) => [e.id, e])),
    [agenda.events],
  );
  const guidesById = useMemo(
    () => new Map(agenda.guides.map((g) => [g.id, g])),
    [agenda.guides],
  );

  // Scroll al último mensaje
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.messages, chat.loading]);

  useEffect(() => {
    if (open && !minimized) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open, minimized]);

  const showQuickChips = chat.messages.length <= 1 && !chat.loading;

  return (
    <>
      {/* ── Botón flotante ── */}
      <button
        ref={drag.btnRef}
        onClick={() => {
          if (!drag.isDragging.current) {
            setOpen(true);
            setMinimized(false);
          }
        }}
        onTouchStart={drag.onTouchStart}
        onTouchMove={drag.onTouchMove}
        onTouchEnd={drag.onTouchEnd}
        className={[
          "fixed z-50 w-16 h-16 rounded-full",
          "bg-gradient-to-br from-indigo-500 via-purple-500 to-fuchsia-500",
          "shadow-[0_8px_30px_rgba(139,92,246,0.45)]",
          "text-white flex items-center justify-center",
          "hover:scale-105 active:scale-95 transition-all duration-300",
          "ring-4 ring-white/10",
          "bottom-20 right-4 lg:bottom-6 lg:right-6",
          open ? "opacity-0 pointer-events-none" : "opacity-100",
        ].join(" ")}
        style={{ touchAction: "none" }}
        title="Mila · Consultora IA"
      >
        <Sparkles size={26} className="drop-shadow" />
      </button>

      {/* ── Panel de Mila ── */}
      {open && (
        <div
          className={[
            "fixed z-50 flex flex-col overflow-hidden",
            "bg-base-100 border border-base-content/10 shadow-2xl",
            "backdrop-blur-xl",
            fullscreen
              ? "inset-0 rounded-none"
              : [
                  "inset-0 rounded-none",
                  "lg:inset-auto lg:bottom-6 lg:right-6",
                  "lg:w-[400px] lg:h-[640px] lg:rounded-3xl",
                ].join(" "),
            minimized ? "h-14 lg:h-14" : "",
            "transition-all duration-200",
          ].join(" ")}
        >
          {/* Cabecera */}
          <div className="flex items-center gap-3 px-4 h-14 shrink-0 bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 text-white">
            <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="flex flex-col flex-1 min-w-0">
              <span className="text-sm font-bold leading-none">Mila</span>
              <span className="text-[10px] text-white/70 mt-0.5">
                Consultora IA · TourManager
              </span>
            </div>
            <button
              onClick={() => {
                chat.refreshConvList();
                chat.setHistoryOpen((v) => !v);
              }}
              className={HEADER_BTN}
              title="Historial"
              aria-label="Historial de conversaciones"
            >
              <History size={14} />
            </button>
            <button
              onClick={chat.newConversation}
              className={HEADER_BTN}
              title="Nueva conversación"
              aria-label="Nueva conversación"
            >
              <Plus size={14} />
            </button>
            <button
              onClick={() => setFullscreen((f) => !f)}
              className={`hidden lg:flex ${HEADER_BTN}`}
              title={fullscreen ? "Restaurar" : "Pantalla completa"}
            >
              {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button onClick={() => setMinimized(!minimized)} className={HEADER_BTN}>
              <Minus size={14} />
            </button>
            <button
              onClick={() => {
                setOpen(false);
                chat.setHistoryOpen(false);
              }}
              className={HEADER_BTN}
            >
              <X size={14} />
            </button>
          </div>

          {!minimized && (
            <>
              {/* Mensajes */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-3">
                {chat.messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    msg={msg}
                    agenda={agenda}
                    eventsById={eventsById}
                    guidesById={guidesById}
                    onChanged={onChanged}
                  />
                ))}

                {chat.loading && (
                  <div className="flex items-start">
                    <div className="bg-base-200 rounded-2xl rounded-bl-sm px-3 py-2 flex items-center gap-2">
                      <Loader2
                        size={14}
                        className="animate-spin text-indigo-500"
                      />
                      <span className="text-xs opacity-50">
                        {chat.statusLabel}
                      </span>
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {/* Sugerencias rápidas */}
              {showQuickChips && (
                <div className="flex flex-wrap gap-2 px-4 pb-2 shrink-0">
                  {QUICK_SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => chat.send(q)}
                      disabled={!contextReady}
                      className="text-xs px-3 py-1.5 rounded-full bg-gradient-to-r from-indigo-500/10 to-fuchsia-500/10 border border-indigo-500/20 text-indigo-500 hover:from-indigo-500/20 hover:to-fuchsia-500/20 transition-colors disabled:opacity-40"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {/* Input */}
              <div className="px-3 pb-3 pt-2 border-t border-base-content/5 flex gap-2 items-center shrink-0">
                <button
                  onClick={voice.toggle}
                  className={[
                    "btn btn-circle btn-sm shrink-0 border-none",
                    voice.listening
                      ? "bg-error/20 text-error animate-pulse"
                      : "bg-base-200 text-base-content/40 hover:text-base-content",
                  ].join(" ")}
                  title={voice.listening ? "Detener grabación" : "Hablar"}
                >
                  {voice.listening ? <MicOff size={15} /> : <Mic size={15} />}
                </button>

                <input
                  ref={inputRef}
                  type="text"
                  value={chat.input}
                  onChange={(e) => chat.setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && chat.send()}
                  placeholder={
                    contextReady
                      ? "Escribe o habla con Mila..."
                      : "Cargando agenda..."
                  }
                  className="flex-1 min-w-0 bg-base-200 text-base-content text-sm rounded-full px-4 py-2.5 outline-none border border-base-content/5 focus:border-indigo-400/40 placeholder:opacity-30 transition-colors"
                />

                <button
                  onClick={() => chat.send()}
                  disabled={!chat.input.trim() || chat.loading || !contextReady}
                  className="btn btn-circle btn-sm bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white border-none hover:opacity-90 disabled:opacity-30 shrink-0"
                >
                  <Send size={14} />
                </button>
              </div>

              {chat.historyOpen && (
                <HistoryPanel
                  conversations={chat.convList}
                  currentId={chat.convId}
                  onNew={chat.newConversation}
                  onOpen={chat.openConversation}
                  onDelete={chat.removeConversation}
                />
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
