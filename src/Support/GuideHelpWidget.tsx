import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  ImagePlus,
  Lightbulb,
  Loader2,
  Send,
  Ticket,
  AlertTriangle,
  X,
} from "lucide-react";
import { useAuth } from "../login/AuthContext";
import SupportIcon from "./SupportIcon";
import { useDraggableFab } from "./UseDraggableFab";
import { fetchTours } from "../Calendars/Services/Supabase.adapter";
import {
  CATEGORY_LABEL,
  KIND_LABEL,
  MAX_PHOTOS,
  STATUS_LABEL,
  askGuideAssistant,
  createTicket,
  fetchMyTickets,
  isAssistantUnavailable,
  signedPhotoUrls,
  uploadTicketPhoto,
  type AgentMessage,
  type AgentTicketDraft,
  type SupportTicket,
  type TicketCategory,
  type TicketKind,
  type TicketPriority,
} from "./Services/Support.adapter";

// Agente de ayuda para guías. NO accede a la base de datos: la IA solo
// conversa (edge guide-assistant). Los tickets los crea esta pantalla con la
// sesión de la guía, mediante la RPC create_support_ticket.

const AGENT = "Nora";

type Mode = "problem" | "suggestion";
type View = "home" | "chat" | "form" | "tickets" | "sent";

interface ChatBubble extends AgentMessage {
  id: string;
  error?: boolean; // los "error" nunca se mandan al modelo ni al resumen del ticket
  notice?: boolean; // aviso de la propia app (no es de la IA)
}

// La IA está en pruebas con cuota limitada. Cuando falla (429, 503, caída...)
// se enseña SOLO esto, nunca el error técnico.
const AI_DOWN_NOTICE =
  "Esta sección está en pruebas y tiene un número limitado de consultas, que de momento se han agotado. Vuelve a probar más tarde. Mientras tanto puedes enviar tu caso a coordinación desde aquí.";

const CHIPS: Record<Mode, string[]> = {
  problem: [
    "No me deja confirmar un tour",
    "No encuentro dónde subir el voucher",
    "No sé con qué correo entrar",
  ],
  suggestion: [],
};

const STATUS_STYLE: Record<string, string> = {
  open: "bg-amber-100 text-amber-700",
  in_progress: "bg-sky-100 text-sky-700",
  resolved: "bg-emerald-100 text-emerald-700",
  closed: "bg-base-200 text-base-content/60",
};

const dateShort = (iso: string) =>
  new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
  });

export default function GuideHelp() {
  const { profile, loading, isAdmin } = useAuth();
  if (loading || !profile || isAdmin) return null;
  return <GuideHelpWidget />;
}

function GuideHelpWidget() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("home");
  const [mode, setMode] = useState<Mode>("problem");
  const [bubbles, setBubbles] = useState<ChatBubble[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState<AgentTicketDraft | null>(null);
  const [openCount, setOpenCount] = useState(0);
  const [sentNumber, setSentNumber] = useState<number | null>(null);
  const [aiDown, setAiDown] = useState(false);
  const fab = useDraggableFab("help-fab-pos", 56);
  const bottomRef = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(() => {
    fetchMyTickets()
      .then((t) => setOpenCount(t.filter((x) => x.status === "open" || x.status === "in_progress").length))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (open) refreshCount();
  }, [open, refreshCount]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [bubbles, thinking]);

  const start = (m: Mode) => {
    setMode(m);
    setDraft(null);
    setAiDown(false);
    setBubbles([
      {
        id: "hi",
        role: "assistant",
        content:
          m === "problem"
            ? `Soy ${AGENT}. Cuéntame qué te pasa y lo vemos juntas. Si no se arregla, lo pasamos a coordinación.`
            : `Soy ${AGENT}. Cuéntame tu idea o lo que mejorarías de la app y se la hago llegar a coordinación.`,
      },
    ]);
    setView("chat");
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
      setBubbles((p) => [...p, { id: `a${Date.now()}`, role: "assistant", content: r.reply }]);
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
                  content: AI_DOWN_NOTICE,
                  error: true,
                  notice: true,
                },
              ],
        );
      } else {
        // Errores propios (p. ej. "vas muy rápido"): mensaje corto sin detalles
        setBubbles((p) => [
          ...p,
          {
            id: `e${Date.now()}`,
            role: "assistant",
            content:
              (e as Error).message && !/^(Edge|Functions|Failed|TypeError)/i.test((e as Error).message)
                ? (e as Error).message
                : "No he podido responder. Inténtalo de nuevo.",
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

  const fallbackDraft = (): AgentTicketDraft => {
    const said = bubbles
      .filter((b) => b.role === "user")
      .map((b) => b.content)
      .join("\n");
    const first = bubbles.find((b) => b.role === "user")?.content ?? "";
    return {
      subject: first.slice(0, 80) || (mode === "suggestion" ? "Sugerencia" : "Incidencia"),
      description: said,
      category: "otro",
      priority: "normal",
    };
  };

  const close = () => {
    setOpen(false);
  };

  return (
    <>
      <button
        ref={fab.ref}
        {...fab.handlers}
        onClick={() => {
          if (fab.consumeDragClick()) return; // era un arrastre, no un toque
          setOpen(true);
        }}
        style={fab.style}
        title="Ayuda (arrástrame si estorbo)"
        aria-label="Abrir ayuda"
        className={[
          "fixed z-50 w-14 h-14 rounded-full text-white flex items-center justify-center select-none",
          "bg-gradient-to-br from-teal-500 to-emerald-500 shadow-[0_8px_30px_rgba(16,185,129,0.4)]",
          "ring-4 ring-white/10 transition-transform duration-200",
          fab.dragging
            ? "scale-110 cursor-grabbing"
            : "cursor-grab hover:scale-105 active:scale-95",
          "bottom-20 right-4 lg:bottom-6 lg:right-6",
          open ? "opacity-0 pointer-events-none" : "opacity-100",
        ].join(" ")}
      >
        <SupportIcon size={26} />
        {openCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-fuchsia-500 text-[10px] font-bold flex items-center justify-center">
            {openCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={[
            "fixed z-50 inset-0 flex flex-col overflow-hidden bg-base-100",
            "lg:inset-auto lg:bottom-6 lg:right-6 lg:w-[400px] lg:h-[640px] lg:rounded-3xl",
            "border border-base-content/10 shadow-2xl",
          ].join(" ")}
        >
          <div className="flex items-center gap-2 px-3 h-14 shrink-0 bg-gradient-to-r from-teal-600 to-emerald-600 text-white">
            {view !== "home" && view !== "sent" ? (
              <button
                onClick={() => setView(view === "form" ? "chat" : "home")}
                className="btn btn-ghost btn-circle btn-xs text-white/80"
                aria-label="Atrás"
              >
                <ChevronLeft size={16} />
              </button>
            ) : (
              <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                <SupportIcon size={16} />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold leading-none">{AGENT}</div>
              <div className="text-[10px] text-white/70 mt-0.5">Ayuda · TourManager</div>
            </div>
            <button onClick={close} className="btn btn-ghost btn-circle btn-xs text-white/80" aria-label="Cerrar">
              <X size={15} />
            </button>
          </div>

          {view === "home" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
              <p className="text-sm text-base-content/70">
                Hola, soy {AGENT}. ¿En qué te ayudo?
              </p>
              <button
                onClick={() => start("problem")}
                className="flex items-center gap-3 rounded-2xl border border-base-content/10 p-4 text-left hover:bg-base-200 active:scale-[0.98] transition"
              >
                <span className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} />
                </span>
                <span>
                  <span className="block text-sm font-bold">Tengo un problema</span>
                  <span className="block text-xs opacity-60">Una duda o algo que no funciona</span>
                </span>
              </button>
              <button
                onClick={() => start("suggestion")}
                className="flex items-center gap-3 rounded-2xl border border-base-content/10 p-4 text-left hover:bg-base-200 active:scale-[0.98] transition"
              >
                <span className="w-11 h-11 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
                  <Lightbulb size={22} />
                </span>
                <span>
                  <span className="block text-sm font-bold">Quiero sugerir algo</span>
                  <span className="block text-xs opacity-60">Una idea para mejorar la app</span>
                </span>
              </button>
              <button
                onClick={() => setView("tickets")}
                className="flex items-center gap-3 rounded-2xl border border-base-content/10 p-4 text-left hover:bg-base-200 active:scale-[0.98] transition"
              >
                <span className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                  <Ticket size={22} />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-bold">Mis tickets</span>
                  <span className="block text-xs opacity-60">
                    {openCount > 0 ? `${openCount} abierto${openCount > 1 ? "s" : ""}` : "Lo que has enviado a coordinación"}
                  </span>
                </span>
              </button>
            </div>
          )}

          {view === "chat" && (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 flex flex-col gap-2.5">
                {bubbles.map((b) => (
                  <div key={b.id} className={`flex ${b.role === "user" ? "justify-end" : "justify-start"}`}>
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
                      <span className="text-xs opacity-50">{AGENT} está escribiendo…</span>
                    </div>
                  </div>
                )}

                {(draft || canEscalate || aiDown) && !thinking && (
                  <div className="rounded-2xl border border-teal-500/30 bg-teal-500/5 p-3 flex flex-col gap-2">
                    <span className="text-xs text-base-content/70">
                      {draft
                        ? mode === "suggestion"
                          ? "¿Se la mando a coordinación?"
                          : "Esto lo tiene que ver coordinación."
                        : aiDown
                          ? "Puedes enviar tu caso igualmente."
                          : "¿No se ha resuelto?"}
                    </span>
                    <button
                      onClick={() => {
                        if (!draft) setDraft(fallbackDraft());
                        setView("form");
                      }}
                      className="btn btn-sm bg-gradient-to-r from-teal-500 to-emerald-500 text-white border-none"
                    >
                      {mode === "suggestion" ? "Revisar y enviar sugerencia" : "Revisar y enviar a coordinación"}
                    </button>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {bubbles.length <= 1 && CHIPS[mode].length > 0 && !thinking && (
                <div className="flex flex-wrap gap-2 px-4 pb-2 shrink-0">
                  {CHIPS[mode].map((q) => (
                    <button
                      key={q}
                      onClick={() => send(q)}
                      className="text-xs px-3 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-700 hover:bg-teal-500/20 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              <div className="px-3 pb-3 pt-2 border-t border-base-content/5 flex gap-2 items-center shrink-0">
                <input
                  value={input}
                  maxLength={1000}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder="Escribe aquí…"
                  className="flex-1 min-w-0 bg-base-200 text-sm rounded-full px-4 py-2.5 outline-none border border-base-content/5 focus:border-teal-400/50"
                />
                <button
                  onClick={() => send()}
                  disabled={!input.trim() || thinking}
                  className="btn btn-circle btn-sm bg-gradient-to-br from-teal-500 to-emerald-500 text-white border-none disabled:opacity-30 shrink-0"
                  aria-label="Enviar"
                >
                  <Send size={14} />
                </button>
              </div>
            </>
          )}

          {view === "form" && draft && (
            <TicketForm
              kind={mode === "suggestion" ? "suggestion" : "incident"}
              draft={draft}
              chatSummary={summary}
              onSent={(n) => {
                setSentNumber(n);
                setView("sent");
                refreshCount();
              }}
            />
          )}

          {view === "sent" && (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <Check size={28} />
              </span>
              <p className="text-base font-bold">Enviado a coordinación</p>
              <p className="text-sm opacity-60">
                {sentNumber ? `Ticket #${sentNumber}. ` : ""}Te avisaremos aquí cuando respondan.
              </p>
              <button className="btn btn-sm" onClick={() => setView("tickets")}>
                Ver mis tickets
              </button>
            </div>
          )}

          {view === "tickets" && <MyTickets />}
        </div>
      )}
    </>
  );
}

// ─── FORMULARIO DE TICKET ─────────────────────────────────────────────────────
function TicketForm({
  kind,
  draft,
  chatSummary,
  onSent,
}: {
  kind: TicketKind;
  draft: AgentTicketDraft;
  chatSummary: string;
  onSent: (number: number | null) => void;
}) {
  const [subject, setSubject] = useState(draft.subject);
  const [description, setDescription] = useState(draft.description);
  const [category, setCategory] = useState<TicketCategory>(draft.category);
  const [priority, setPriority] = useState<TicketPriority>(draft.priority);
  const [tourId, setTourId] = useState<string | null>(null);
  const [tours, setTours] = useState<{ id: string; label: string }[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (kind !== "incident") return;
    fetchTours()
      .then((all) => {
        const from = new Date();
        from.setDate(from.getDate() - 14);
        const to = new Date();
        to.setDate(to.getDate() + 30);
        const f = from.toLocaleDateString("sv-SE");
        const t = to.toLocaleDateString("sv-SE");
        setTours(
          all
            .filter((e) => {
              const d = String(e.date).slice(0, 10);
              return d >= f && d <= t;
            })
            .sort((a, b) => String(a.date).localeCompare(String(b.date)))
            .slice(0, 30)
            .map((e) => ({
              id: e.id,
              label: `${dateShort(String(e.date).slice(0, 10))} · ${e.tour}`,
            })),
        );
      })
      .catch(() => {});
  }, [kind]);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const addFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    // FileList es "viva": al vaciar el input más abajo, quedaría en 0 archivos
    // antes de que React ejecute el updater de setFiles. Se copia ANTES.
    const picked = Array.from(list);
    setFiles((p) => [...p, ...picked].slice(0, MAX_PHOTOS));
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    setErr(null);
    if (subject.trim().length < 3 || description.trim().length < 3) {
      setErr("Escribe un asunto y una descripción.");
      return;
    }
    setBusy(true);
    try {
      const paths: string[] = [];
      for (const f of files) paths.push(await uploadTicketPhoto(f));
      const id = await createTicket({
        kind,
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority: kind === "incident" ? priority : "normal",
        tourId,
        photos: paths,
        chatSummary,
      });
      // el número se lee de la lista (el id es un uuid)
      const mine = await fetchMyTickets().catch(() => [] as SupportTicket[]);
      onSent(mine.find((t) => t.id === id)?.number ?? null);
    } catch (e) {
      setErr((e as Error).message || "No se pudo enviar. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const seg = (active: boolean) =>
    `flex-1 px-2 py-2 text-xs font-semibold rounded-lg transition ${
      active ? "bg-teal-500 text-white" : "bg-base-200 text-base-content/70 hover:bg-base-300"
    }`;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3.5">
      <div>
        <label className="text-[11px] font-semibold opacity-60">Asunto</label>
        <input
          value={subject}
          maxLength={140}
          onChange={(e) => setSubject(e.target.value)}
          className="mt-1 w-full bg-base-200 rounded-xl px-3 py-2.5 text-sm outline-none"
        />
      </div>
      <div>
        <label className="text-[11px] font-semibold opacity-60">Qué ha pasado</label>
        <textarea
          value={description}
          maxLength={4000}
          rows={5}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full bg-base-200 rounded-xl px-3 py-2.5 text-sm outline-none resize-none"
        />
      </div>

      <div>
        <label className="text-[11px] font-semibold opacity-60">Tema</label>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {(Object.keys(CATEGORY_LABEL) as TicketCategory[]).map((c) => (
            <button key={c} type="button" onClick={() => setCategory(c)} className={`${seg(category === c)} flex-none px-3`}>
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
      </div>

      {kind === "incident" && (
        <>
          <div>
            <label className="text-[11px] font-semibold opacity-60">Urgencia</label>
            <div className="mt-1 flex gap-1.5">
              <button type="button" onClick={() => setPriority("normal")} className={seg(priority === "normal")}>
                Normal
              </button>
              <button
                type="button"
                onClick={() => setPriority("urgent")}
                className={`flex-1 px-2 py-2 text-xs font-semibold rounded-lg transition ${
                  priority === "urgent" ? "bg-rose-500 text-white" : "bg-base-200 text-base-content/70 hover:bg-base-300"
                }`}
              >
                Urgente (tour en 24 h)
              </button>
            </div>
          </div>

          {tours.length > 0 && (
            <div>
              <label className="text-[11px] font-semibold opacity-60">Tour relacionado (opcional)</label>
              <div className="mt-1 flex gap-1.5 overflow-x-auto pb-1">
                {tours.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTourId(tourId === t.id ? null : t.id)}
                    className={`shrink-0 max-w-[200px] truncate ${seg(tourId === t.id)} flex-none px-3`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-semibold opacity-60">
              Fotos (opcional, máx. {MAX_PHOTOS})
            </label>
            <div className="mt-1 flex flex-wrap gap-2">
              {previews.map((u, i) => (
                <div key={u} className="relative w-16 h-16 rounded-xl overflow-hidden bg-base-200">
                  <img src={u} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setFiles((p) => p.filter((_, k) => k !== i))}
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center"
                    aria-label="Quitar foto"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
              {files.length < MAX_PHOTOS && (
                <>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-16 h-16 rounded-xl border border-dashed border-base-content/25 flex flex-col items-center justify-center gap-0.5 text-base-content/50 hover:bg-base-200"
                  >
                    {files.length === 0 ? <Camera size={18} /> : <ImagePlus size={18} />}
                    <span className="text-[9px]">Añadir</span>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => addFiles(e.target.files)}
                  />
                </>
              )}
            </div>
          </div>
        </>
      )}

      {err && <p className="text-xs text-error">{err}</p>}
      <button
        onClick={submit}
        disabled={busy}
        className="btn bg-gradient-to-r from-teal-500 to-emerald-500 text-white border-none disabled:opacity-50 mt-auto"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : kind === "suggestion" ? "Enviar sugerencia" : "Enviar a coordinación"}
      </button>
      <p className="text-[10px] opacity-50 text-center -mt-1">
        Coordinación verá este texto, las fotos y un resumen de tu chat con {AGENT}.
      </p>
    </div>
  );
}

// ─── MIS TICKETS ──────────────────────────────────────────────────────────────
function MyTickets() {
  const [list, setList] = useState<SupportTicket[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchMyTickets().then(setList).catch(() => setList([]));
  }, []);

  useEffect(() => {
    const t = list?.find((x) => x.id === openId);
    if (t?.photos.length) signedPhotoUrls(t.photos).then((u) => setUrls((p) => ({ ...p, ...u }))).catch(() => {});
  }, [openId, list]);

  if (!list)
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="animate-spin opacity-40" />
      </div>
    );
  if (!list.length)
    return <div className="flex-1 flex items-center justify-center text-sm opacity-50 p-6 text-center">Aún no has enviado ningún ticket.</div>;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2">
      {list.map((t) => {
        const isOpen = openId === t.id;
        return (
          <div key={t.id} className="rounded-2xl border border-base-content/10 overflow-hidden">
            <button onClick={() => setOpenId(isOpen ? null : t.id)} className="w-full text-left p-3 flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] opacity-50">#{t.number}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[t.status]}`}>
                  {STATUS_LABEL[t.status]}
                </span>
                <span className="text-[10px] opacity-50 ml-auto">{dateShort(t.created_at)}</span>
              </div>
              <span className="text-sm font-semibold leading-snug">{t.subject}</span>
              <span className="text-[11px] opacity-50">
                {KIND_LABEL[t.kind]} · {CATEGORY_LABEL[t.category]}
              </span>
            </button>
            {isOpen && (
              <div className="px-3 pb-3 flex flex-col gap-2 text-sm">
                <p className="whitespace-pre-wrap opacity-80">{t.description}</p>
                {t.photos.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {t.photos.map((p) =>
                      urls[p] ? (
                        <a key={p} href={urls[p]} target="_blank" rel="noreferrer">
                          <img src={urls[p]} alt="" className="w-16 h-16 rounded-xl object-cover" />
                        </a>
                      ) : (
                        <div key={p} className="w-16 h-16 rounded-xl bg-base-200" />
                      ),
                    )}
                  </div>
                )}
                {t.admin_reply && (
                  <div className="rounded-xl bg-teal-500/10 border border-teal-500/20 p-2.5">
                    <div className="text-[10px] font-bold text-teal-700 mb-0.5">Respuesta de coordinación</div>
                    <p className="whitespace-pre-wrap">{t.admin_reply}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}