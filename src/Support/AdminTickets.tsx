import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  Check,
  ChevronDown,
  Inbox,
  Lightbulb,
  Loader2,
  MapPin,
  MessageCircle,
  AlertTriangle,
  X,
} from "lucide-react";
import {
  CATEGORY_LABEL,
  KIND_LABEL,
  STATUS_LABEL,
  fetchAllTickets,
  fetchOpenTicketsCount,
  signedPhotoUrls,
  subscribeTickets,
  updateTicket,
  type SupportTicket,
  type TicketPriority,
  type TicketStatus,
} from "./Services/Support.adapter";

// Sección "Tickets" de coordinación. Móntala como una página más del panel de
// admin (ruta + entrada de menú) y usa useOpenTicketsCount() para la insignia.

export function useOpenTicketsCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => fetchOpenTicketsCount().then((v) => alive && setN(v));
    load();
    const off = subscribeTickets(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return n;
}

const STATUS_STYLE: Record<TicketStatus, string> = {
  open: "bg-amber-100 text-amber-700",
  in_progress: "bg-sky-100 text-sky-700",
  resolved: "bg-emerald-100 text-emerald-700",
  closed: "bg-base-200 text-base-content/60",
};

type StatusFilter = "active" | TicketStatus | "all";
type KindFilter = "all" | "incident" | "suggestion";

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "active", label: "Pendientes" },
  { key: "open", label: "Abiertos" },
  { key: "in_progress", label: "En curso" },
  { key: "resolved", label: "Resueltos" },
  { key: "all", label: "Todos" },
];
const KIND_FILTERS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "Todo" },
  { key: "incident", label: "Incidencias" },
  { key: "suggestion", label: "Sugerencias" },
];

const when = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const digits = (p: string | null) => (p ? p.replace(/[^\d]/g, "") : "");

export default function AdminTickets() {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusF, setStatusF] = useState<StatusFilter>("active");
  const [kindF, setKindF] = useState<KindFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchAllTickets()
      .then((t) => {
        setTickets(t);
        setError(null);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  useEffect(() => {
    load();
    return subscribeTickets(load);
  }, [load]);

  const shown = useMemo(() => {
    const list = tickets ?? [];
    return list
      .filter((t) =>
        statusF === "all" ? true : statusF === "active" ? t.status === "open" || t.status === "in_progress" : t.status === statusF,
      )
      .filter((t) => (kindF === "all" ? true : t.kind === kindF))
      // urgentes primero, luego más recientes
      .sort((a, b) => Number(b.priority === "urgent") - Number(a.priority === "urgent") || b.created_at.localeCompare(a.created_at));
  }, [tickets, statusF, kindF]);

  const counts = useMemo(() => {
    const c = { open: 0, in_progress: 0, urgent: 0 };
    for (const t of tickets ?? []) {
      if (t.status === "open") c.open++;
      if (t.status === "in_progress") c.in_progress++;
      if ((t.status === "open" || t.status === "in_progress") && t.priority === "urgent") c.urgent++;
    }
    return c;
  }, [tickets]);

  const selected = tickets?.find((t) => t.id === selectedId) ?? null;

  const seg = (on: boolean) =>
    `px-3 py-1.5 text-xs font-semibold rounded-full transition ${on ? "bg-base-content text-base-100" : "bg-base-200 text-base-content/70 hover:bg-base-300"}`;

  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold">Tickets</h1>
          <p className="text-xs opacity-60">Incidencias y sugerencias de las guías</p>
        </div>
        <div className="flex gap-2 text-center">
          <Kpi label="Abiertos" value={counts.open} />
          <Kpi label="En curso" value={counts.in_progress} />
          <Kpi label="Urgentes" value={counts.urgent} tone={counts.urgent ? "text-rose-600" : undefined} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_FILTERS.map((f) => (
            <button key={f.key} onClick={() => setStatusF(f.key)} className={`${seg(statusF === f.key)} shrink-0`}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {KIND_FILTERS.map((f) => (
            <button key={f.key} onClick={() => setKindF(f.key)} className={seg(kindF === f.key)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-error">No se pudieron cargar los tickets: {error}</p>}
      {!tickets && !error && (
        <div className="py-16 flex justify-center">
          <Loader2 className="animate-spin opacity-40" />
        </div>
      )}
      {tickets && shown.length === 0 && (
        <div className="py-16 flex flex-col items-center gap-2 text-sm opacity-50">
          <Inbox size={28} />
          Nada por aquí.
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        {shown.map((t) => (
          <button
            key={t.id}
            onClick={() => setSelectedId(t.id)}
            className="text-left rounded-2xl border border-base-content/10 bg-base-100 hover:bg-base-200/60 active:scale-[0.995] transition p-3.5 flex gap-3 cursor-pointer"
          >
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                t.kind === "suggestion" ? "bg-violet-100 text-violet-600" : t.priority === "urgent" ? "bg-rose-100 text-rose-600" : "bg-amber-100 text-amber-600"
              }`}
            >
              {t.kind === "suggestion" ? <Lightbulb size={19} /> : <AlertTriangle size={19} />}
            </span>
            <span className="flex-1 min-w-0 flex flex-col gap-1">
              <span className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] opacity-50">#{t.number}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                {t.priority === "urgent" && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white">URGENTE</span>
                )}
                {t.photos.length > 0 && (
                  <span className="text-[10px] opacity-60 flex items-center gap-0.5">
                    <Camera size={11} />
                    {t.photos.length}
                  </span>
                )}
                <span className="text-[10px] opacity-50 ml-auto">{when(t.created_at)}</span>
              </span>
              <span className="text-sm font-semibold leading-snug truncate">{t.subject}</span>
              <span className="text-[11px] opacity-60 truncate">
                {t.guide?.name ?? "Guía"} · {KIND_LABEL[t.kind]} · {CATEGORY_LABEL[t.category]}
              </span>
            </span>
          </button>
        ))}
      </div>

      {selected && (
        <TicketDetail
          key={selected.id}
          ticket={selected}
          onClose={() => setSelectedId(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl bg-base-200 px-3 py-1.5 min-w-[64px]">
      <div className={`text-lg font-bold leading-none ${tone ?? ""}`}>{value}</div>
      <div className="text-[10px] opacity-60 mt-0.5">{label}</div>
    </div>
  );
}

// ─── DETALLE ──────────────────────────────────────────────────────────────────
function TicketDetail({
  ticket,
  onClose,
  onSaved,
}: {
  ticket: SupportTicket;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<TicketStatus>(ticket.status);
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const [reply, setReply] = useState(ticket.admin_reply ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [zoom, setZoom] = useState<string | null>(null);
  const [showChat, setShowChat] = useState(false);

  useEffect(() => {
    if (ticket.photos.length) signedPhotoUrls(ticket.photos).then(setUrls).catch(() => {});
  }, [ticket.photos]);

  const dirty = status !== ticket.status || priority !== ticket.priority || reply.trim() !== (ticket.admin_reply ?? "").trim();

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      await updateTicket(ticket.id, {
        status,
        priority,
        admin_reply: reply.trim() || null,
      });
      setSaved(true);
      onSaved();
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const wa = digits(ticket.guide?.phone ?? null);
  const seg = (on: boolean, tone = "bg-base-content text-base-100") =>
    `flex-1 px-2 py-2 text-xs font-semibold rounded-lg transition ${on ? tone : "bg-base-200 text-base-content/70 hover:bg-base-300"}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[10010] flex items-stretch lg:items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`Ticket ${ticket.number}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full lg:max-w-xl lg:max-h-[90vh] bg-base-100 lg:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="flex items-center gap-2 px-4 h-14 shrink-0 border-b border-base-content/10">
          <span className="text-sm font-bold">Ticket #{ticket.number}</span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[ticket.status]}`}>{STATUS_LABEL[ticket.status]}</span>
          <button onClick={onClose} className="btn btn-ghost btn-circle btn-sm ml-auto" aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4">
          <div>
            <div className="text-base font-bold leading-snug">{ticket.subject}</div>
            <div className="text-[11px] opacity-60 mt-0.5">
              {KIND_LABEL[ticket.kind]} · {CATEGORY_LABEL[ticket.category]} · {when(ticket.created_at)}
            </div>
          </div>

          <div className="rounded-2xl bg-base-200 p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold truncate">{ticket.guide?.name ?? "Guía"}</div>
              <div className="text-[11px] opacity-60 truncate">{ticket.guide?.phone ?? ticket.guide?.email ?? "Sin contacto"}</div>
            </div>
            {wa && (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm btn-circle bg-emerald-500 border-none text-white"
                aria-label="WhatsApp"
              >
                <MessageCircle size={15} />
              </a>
            )}
          </div>

          {ticket.tour && (
            <div className="flex items-center gap-2 text-xs opacity-80">
              <MapPin size={14} />
              Tour: {String(ticket.tour.date).slice(0, 10)} · {ticket.tour.tour_type ?? "—"}
              {ticket.tour.service_id ? ` · ${ticket.tour.service_id}` : ""}
            </div>
          )}

          <p className="text-sm whitespace-pre-wrap leading-relaxed">{ticket.description}</p>

          {ticket.photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {ticket.photos.map((p) =>
                urls[p] ? (
                  <button key={p} onClick={() => setZoom(urls[p])} className="cursor-pointer">
                    <img src={urls[p]} alt="" className="w-24 h-24 rounded-xl object-cover" />
                  </button>
                ) : (
                  <div key={p} className="w-24 h-24 rounded-xl bg-base-200 animate-pulse" />
                ),
              )}
            </div>
          )}

          {ticket.chat_summary && (
            <div className="rounded-2xl border border-base-content/10">
              <button onClick={() => setShowChat((v) => !v)} className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold cursor-pointer">
                Chat previo con el asistente
                <ChevronDown size={14} className={`transition ${showChat ? "rotate-180" : ""}`} />
              </button>
              {showChat && <p className="px-3 pb-3 text-xs whitespace-pre-wrap opacity-70">{ticket.chat_summary}</p>}
            </div>
          )}

          <div>
            <div className="text-[11px] font-semibold opacity-60 mb-1">Estado</div>
            <div className="flex gap-1.5">
              {(Object.keys(STATUS_LABEL) as TicketStatus[]).map((s) => (
                <button key={s} onClick={() => setStatus(s)} className={seg(status === s)}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>

          {ticket.kind === "incident" && (
            <div>
              <div className="text-[11px] font-semibold opacity-60 mb-1">Prioridad</div>
              <div className="flex gap-1.5">
                <button onClick={() => setPriority("normal")} className={seg(priority === "normal")}>
                  Normal
                </button>
                <button onClick={() => setPriority("urgent")} className={seg(priority === "urgent", "bg-rose-500 text-white")}>
                  Urgente
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="text-[11px] font-semibold opacity-60 mb-1">Respuesta para la guía</div>
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="La guía la verá en «Mis tickets» y recibirá un aviso."
              className="w-full bg-base-200 rounded-xl px-3 py-2.5 text-sm outline-none resize-none"
            />
          </div>
          {err && <p className="text-xs text-error">{err}</p>}
        </div>

        <div className="p-3 border-t border-base-content/10 shrink-0">
          <button onClick={save} disabled={saving || !dirty} className="btn w-full btn-neutral disabled:opacity-40">
            {saving ? <Loader2 size={16} className="animate-spin" /> : saved ? <><Check size={16} /> Guardado</> : "Guardar cambios"}
          </button>
        </div>
      </div>

      {zoom && (
        <div
          className="fixed inset-0 z-[10020] bg-black/85 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setZoom(null);
          }}
        >
          <img src={zoom} alt="" className="max-w-full max-h-full rounded-xl" />
        </div>
      )}
    </div>,
    document.body,
  );
}