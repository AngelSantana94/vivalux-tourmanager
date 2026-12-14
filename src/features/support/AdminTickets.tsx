import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Camera,
  Inbox,
  Lightbulb,
  Loader2,
} from "lucide-react";
import {
  fetchAllTickets,
  subscribeTickets,
  type SupportTicket,
  type TicketStatus,
} from "./services/support.adapter";
import { STATUS_STYLE } from "./ticketStyles";
import { formatDateTime } from "./formatDate";
import TicketDetail from "./TicketDetail";

// Sección "Tickets" de coordinación (vista "tickets" del panel). La insignia
// del menú usa useOpenTicketsCount().

type StatusFilter = "active" | TicketStatus | "all";
type KindFilter = "all" | "incident" | "suggestion";

const STATUS_FILTERS: StatusFilter[] = [
  "active",
  "open",
  "in_progress",
  "resolved",
  "all",
];
const KIND_FILTERS: KindFilter[] = ["all", "incident", "suggestion"];

export default function AdminTickets() {
  const { t, i18n } = useTranslation("support");
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusF, setStatusF] = useState<StatusFilter>("active");
  const [kindF, setKindF] = useState<KindFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchAllTickets()
      .then((list) => {
        setTickets(list);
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
    return (
      list
        .filter((tk) =>
          statusF === "all"
            ? true
            : statusF === "active"
              ? tk.status === "open" || tk.status === "in_progress"
              : tk.status === statusF,
        )
        .filter((tk) => (kindF === "all" ? true : tk.kind === kindF))
        // urgentes primero, luego más recientes
        .sort(
          (a, b) =>
            Number(b.priority === "urgent") - Number(a.priority === "urgent") ||
            b.created_at.localeCompare(a.created_at),
        )
    );
  }, [tickets, statusF, kindF]);

  const counts = useMemo(() => {
    const c = { open: 0, in_progress: 0, urgent: 0 };
    for (const tk of tickets ?? []) {
      if (tk.status === "open") c.open++;
      if (tk.status === "in_progress") c.in_progress++;
      if (
        (tk.status === "open" || tk.status === "in_progress") &&
        tk.priority === "urgent"
      )
        c.urgent++;
    }
    return c;
  }, [tickets]);

  const selected = tickets?.find((tk) => tk.id === selectedId) ?? null;

  const seg = (on: boolean) =>
    `px-3 py-1.5 text-xs font-semibold rounded-full transition ${on ? "bg-base-content text-base-100" : "bg-base-200 text-base-content/70 hover:bg-base-300"}`;

  return (
    <div className="p-4 lg:p-6 max-w-4xl mx-auto flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold">{t("admin.title")}</h1>
          <p className="text-xs opacity-60">{t("admin.subtitle")}</p>
        </div>
        <div className="flex gap-2 text-center">
          <Kpi label={t("admin.kpi.open")} value={counts.open} />
          <Kpi label={t("admin.kpi.inProgress")} value={counts.in_progress} />
          <Kpi
            label={t("admin.kpi.urgent")}
            value={counts.urgent}
            tone={counts.urgent ? "text-rose-600" : undefined}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setStatusF(f)}
              className={`${seg(statusF === f)} shrink-0`}
            >
              {t(`admin.statusFilter.${f}`)}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {KIND_FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setKindF(f)}
              className={seg(kindF === f)}
            >
              {t(`admin.kindFilter.${f}`)}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="text-sm text-error">
          {t("admin.loadError", { error })}
        </p>
      )}
      {!tickets && !error && (
        <div className="py-16 flex justify-center">
          <Loader2 className="animate-spin opacity-40" />
        </div>
      )}
      {tickets && shown.length === 0 && (
        <div className="py-16 flex flex-col items-center gap-2 text-sm opacity-50">
          <Inbox size={28} />
          {t("admin.empty")}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        {shown.map((tk) => (
          <button
            key={tk.id}
            onClick={() => setSelectedId(tk.id)}
            className="text-left rounded-2xl border border-base-content/10 bg-base-100 hover:bg-base-200/60 active:scale-[0.995] transition p-3.5 flex gap-3 cursor-pointer"
          >
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                tk.kind === "suggestion"
                  ? "bg-violet-100 text-violet-600"
                  : tk.priority === "urgent"
                    ? "bg-rose-100 text-rose-600"
                    : "bg-amber-100 text-amber-600"
              }`}
            >
              {tk.kind === "suggestion" ? (
                <Lightbulb size={19} />
              ) : (
                <AlertTriangle size={19} />
              )}
            </span>
            <span className="flex-1 min-w-0 flex flex-col gap-1">
              <span className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] opacity-50">#{tk.number}</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[tk.status]}`}
                >
                  {t(`status.${tk.status}`)}
                </span>
                {tk.priority === "urgent" && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white">
                    {t("priority.urgentBadge")}
                  </span>
                )}
                {tk.photos.length > 0 && (
                  <span className="text-[10px] opacity-60 flex items-center gap-0.5">
                    <Camera size={11} />
                    {tk.photos.length}
                  </span>
                )}
                <span className="text-[10px] opacity-50 ml-auto">
                  {formatDateTime(tk.created_at, i18n.language)}
                </span>
              </span>
              <span className="text-sm font-semibold leading-snug truncate">
                {tk.subject}
              </span>
              <span className="text-[11px] opacity-60 truncate">
                {tk.guide?.name ?? t("admin.guideFallback")} ·{" "}
                {t(`kind.${tk.kind}`)} · {t(`category.${tk.category}`)}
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

function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className="rounded-xl bg-base-200 px-3 py-1.5 min-w-[64px]">
      <div className={`text-lg font-bold leading-none ${tone ?? ""}`}>
        {value}
      </div>
      <div className="text-[10px] opacity-60 mt-0.5">{label}</div>
    </div>
  );
}
