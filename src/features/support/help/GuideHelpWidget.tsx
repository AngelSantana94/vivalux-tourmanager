import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  Lightbulb,
  Ticket,
  X,
} from "lucide-react";
import SupportIcon from "./SupportIcon";
import HelpChat from "./HelpChat";
import TicketForm from "./TicketForm";
import MyTickets from "./MyTickets";
import { AGENT } from "./constants";
import { useDraggableFab } from "./useDraggableFab";
import { useHelpChat, type HelpMode } from "./useHelpChat";
import { fetchMyTickets } from "../services/support.adapter";

// Agente de ayuda para guías: botón flotante + panel con inicio, chat,
// formulario de ticket y "Mis tickets". Quién lo ve (guías, no admin) lo
// decide layout/Assistants.tsx.

type View = "home" | "chat" | "form" | "tickets" | "sent";

const HOME_CARD =
  "flex items-center gap-3 rounded-2xl border border-base-content/10 p-4 text-left hover:bg-base-200 active:scale-[0.98] transition";

export default function GuideHelpWidget() {
  const { t } = useTranslation("support");
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("home");
  const [openCount, setOpenCount] = useState(0);
  const [sentNumber, setSentNumber] = useState<number | null>(null);
  const chat = useHelpChat();
  const fab = useDraggableFab("help-fab-pos", 56);

  const refreshCount = useCallback(() => {
    fetchMyTickets()
      .then((list) =>
        setOpenCount(
          list.filter((x) => x.status === "open" || x.status === "in_progress")
            .length,
        ),
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (open) refreshCount();
  }, [open, refreshCount]);

  const start = (m: HelpMode) => {
    chat.start(m);
    setView("chat");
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
        title={t("help.fabTitle")}
        aria-label={t("help.fabLabel")}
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
                aria-label={t("help.back")}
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
              <div className="text-[10px] text-white/70 mt-0.5">
                {t("help.subtitle")}
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="btn btn-ghost btn-circle btn-xs text-white/80"
              aria-label={t("help.close")}
            >
              <X size={15} />
            </button>
          </div>

          {view === "home" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
              <p className="text-sm text-base-content/70">
                {t("help.home.greeting", { agent: AGENT })}
              </p>
              <button onClick={() => start("problem")} className={HOME_CARD}>
                <span className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} />
                </span>
                <span>
                  <span className="block text-sm font-bold">
                    {t("help.home.problemTitle")}
                  </span>
                  <span className="block text-xs opacity-60">
                    {t("help.home.problemDesc")}
                  </span>
                </span>
              </button>
              <button onClick={() => start("suggestion")} className={HOME_CARD}>
                <span className="w-11 h-11 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
                  <Lightbulb size={22} />
                </span>
                <span>
                  <span className="block text-sm font-bold">
                    {t("help.home.suggestionTitle")}
                  </span>
                  <span className="block text-xs opacity-60">
                    {t("help.home.suggestionDesc")}
                  </span>
                </span>
              </button>
              <button onClick={() => setView("tickets")} className={HOME_CARD}>
                <span className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                  <Ticket size={22} />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-bold">
                    {t("help.home.ticketsTitle")}
                  </span>
                  <span className="block text-xs opacity-60">
                    {openCount > 0
                      ? t("help.home.ticketsOpen", { count: openCount })
                      : t("help.home.ticketsDesc")}
                  </span>
                </span>
              </button>
            </div>
          )}

          {view === "chat" && (
            <HelpChat
              chat={chat}
              onReview={() => {
                chat.prepareDraft();
                setView("form");
              }}
            />
          )}

          {view === "form" && chat.draft && (
            <TicketForm
              kind={chat.mode === "suggestion" ? "suggestion" : "incident"}
              draft={chat.draft}
              chatSummary={chat.summary}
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
              <p className="text-base font-bold">{t("help.sent.title")}</p>
              <p className="text-sm opacity-60">
                {sentNumber
                  ? t("help.sent.bodyWithNumber", { number: sentNumber })
                  : t("help.sent.body")}
              </p>
              <button className="btn btn-sm" onClick={() => setView("tickets")}>
                {t("help.sent.viewTickets")}
              </button>
            </div>
          )}

          {view === "tickets" && <MyTickets />}
        </div>
      )}
    </>
  );
}
