import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Loader2, MapPin, MessageCircle, X } from "lucide-react";
import { normalizeWhatsAppPhone } from "../../shared/utils/phone";
import {
  TICKET_STATUSES,
  signedPhotoUrls,
  updateTicket,
  type SupportTicket,
  type TicketPriority,
  type TicketStatus,
} from "./services/support.adapter";
import { STATUS_STYLE } from "./ticketStyles";
import { formatDateTime } from "./formatDate";

interface Props {
  ticket: SupportTicket;
  onClose: () => void;
  onSaved: () => void;
}

// Detalle de un ticket para coordinación: datos, fotos, chat previo y
// cambio de estado / prioridad / respuesta a la guía.
export default function TicketDetail({ ticket, onClose, onSaved }: Props) {
  const { t, i18n } = useTranslation("support");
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
    if (ticket.photos.length)
      signedPhotoUrls(ticket.photos)
        .then(setUrls)
        .catch(() => {});
  }, [ticket.photos]);

  const dirty =
    status !== ticket.status ||
    priority !== ticket.priority ||
    reply.trim() !== (ticket.admin_reply ?? "").trim();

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

  const wa = normalizeWhatsAppPhone(ticket.guide?.phone ?? "");
  const seg = (on: boolean, tone = "bg-base-content text-base-100") =>
    `flex-1 px-2 py-2 text-xs font-semibold rounded-lg transition ${on ? tone : "bg-base-200 text-base-content/70 hover:bg-base-300"}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[10010] flex items-stretch lg:items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t("admin.detail.dialogLabel", { number: ticket.number })}
        onClick={(e) => e.stopPropagation()}
        className="w-full lg:max-w-xl lg:max-h-[90vh] bg-base-100 lg:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="flex items-center gap-2 px-4 h-14 shrink-0 border-b border-base-content/10">
          <span className="text-sm font-bold">
            {t("admin.detail.title", { number: ticket.number })}
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[ticket.status]}`}
          >
            {t(`status.${ticket.status}`)}
          </span>
          <button
            onClick={onClose}
            className="btn btn-ghost btn-circle btn-sm ml-auto"
            aria-label={t("admin.detail.close")}
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4">
          <div>
            <div className="text-base font-bold leading-snug">
              {ticket.subject}
            </div>
            <div className="text-[11px] opacity-60 mt-0.5">
              {t(`kind.${ticket.kind}`)} · {t(`category.${ticket.category}`)} ·{" "}
              {formatDateTime(ticket.created_at, i18n.language)}
            </div>
          </div>

          <div className="rounded-2xl bg-base-200 p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold truncate">
                {ticket.guide?.name ?? t("admin.guideFallback")}
              </div>
              <div className="text-[11px] opacity-60 truncate">
                {ticket.guide?.phone ??
                  ticket.guide?.email ??
                  t("admin.detail.noContact")}
              </div>
            </div>
            {wa && (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm btn-circle bg-emerald-500 border-none text-white"
                aria-label={t("admin.detail.whatsapp")}
              >
                <MessageCircle size={15} />
              </a>
            )}
          </div>

          {ticket.tour && (
            <div className="flex items-center gap-2 text-xs opacity-80">
              <MapPin size={14} />
              {t("admin.detail.tour")}: {String(ticket.tour.date).slice(0, 10)}{" "}
              · {ticket.tour.tour_type ?? "—"}
              {ticket.tour.service_id ? ` · ${ticket.tour.service_id}` : ""}
            </div>
          )}

          <p className="text-sm whitespace-pre-wrap leading-relaxed">
            {ticket.description}
          </p>

          {ticket.photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {ticket.photos.map((p) =>
                urls[p] ? (
                  <button
                    key={p}
                    onClick={() => setZoom(urls[p])}
                    className="cursor-pointer"
                  >
                    <img
                      src={urls[p]}
                      alt=""
                      className="w-24 h-24 rounded-xl object-cover"
                    />
                  </button>
                ) : (
                  <div
                    key={p}
                    className="w-24 h-24 rounded-xl bg-base-200 animate-pulse"
                  />
                ),
              )}
            </div>
          )}

          {ticket.chat_summary && (
            <div className="rounded-2xl border border-base-content/10">
              <button
                onClick={() => setShowChat((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold cursor-pointer"
              >
                {t("admin.detail.previousChat")}
                <ChevronDown
                  size={14}
                  className={`transition ${showChat ? "rotate-180" : ""}`}
                />
              </button>
              {showChat && (
                <p className="px-3 pb-3 text-xs whitespace-pre-wrap opacity-70">
                  {ticket.chat_summary}
                </p>
              )}
            </div>
          )}

          <div>
            <div className="text-[11px] font-semibold opacity-60 mb-1">
              {t("admin.detail.statusLabel")}
            </div>
            <div className="flex gap-1.5">
              {TICKET_STATUSES.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={seg(status === s)}
                >
                  {t(`status.${s}`)}
                </button>
              ))}
            </div>
          </div>

          {ticket.kind === "incident" && (
            <div>
              <div className="text-[11px] font-semibold opacity-60 mb-1">
                {t("admin.detail.priorityLabel")}
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setPriority("normal")}
                  className={seg(priority === "normal")}
                >
                  {t("priority.normal")}
                </button>
                <button
                  onClick={() => setPriority("urgent")}
                  className={seg(priority === "urgent", "bg-rose-500 text-white")}
                >
                  {t("priority.urgent")}
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="text-[11px] font-semibold opacity-60 mb-1">
              {t("admin.detail.replyLabel")}
            </div>
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={4}
              maxLength={4000}
              placeholder={t("admin.detail.replyPlaceholder")}
              className="w-full bg-base-200 rounded-xl px-3 py-2.5 text-sm outline-none resize-none"
            />
          </div>
          {err && <p className="text-xs text-error">{err}</p>}
        </div>

        <div className="p-3 border-t border-base-content/10 shrink-0">
          <button
            onClick={save}
            disabled={saving || !dirty}
            className="btn w-full btn-neutral disabled:opacity-40"
          >
            {saving ? (
              <Loader2 size={16} className="animate-spin" />
            ) : saved ? (
              <>
                <Check size={16} /> {t("admin.detail.saved")}
              </>
            ) : (
              t("admin.detail.save")
            )}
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
