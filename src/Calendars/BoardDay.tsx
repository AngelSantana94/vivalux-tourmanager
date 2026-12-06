import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  Check,
  CheckCircle2,
  Clock,
  Sun,
  Sunrise,
  Sunset,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { CalendarEvent } from "./CreateEventModal";
import { useAuth } from "../login/AuthContext";
// Ajusta la ruta si la carpeta de EventBody / EventPage se llama distinto.
import LanguageFlag, { hasLanguageFlag } from "./Events/LanguageFlag";
import AddTourMenu from "./AddTourMenu";
import { TourStatusBadge } from "./TourStatusBadge";
import NoGuideCorner from "./NoGuideCorner";
import {
  eventProviderColor,
  eventProviderGradient,
  providerCardStyle,
} from "./ProviderColors";
import {
  fetchCurrentGuideId,
  isTourWithoutGuide,
  normalizePeriod,
  respondToAssignment,
  type GuideRef,
  type SlotAssignment,
  type TourPeriod,
} from "./Services/Supabase.adapter";
// Ajusta la ruta a donde tengas el hook de avatares.
import useGuideAvatars from "./UseGuideAvatar";

interface BoardDayProps {
  selectedDate: string;
  events: CalendarEvent[];
  onUploadDocument?: () => void;
  onSelectEvent: (eventId: string) => void;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// ─── FRANJAS ────────────────────────────────────────────────────────────────
// Mismo orden que BoardWeek y el panel de guías: Fullday / AM / PM / NT.
// Cada franja es una banda horizontal con su cabecera; solo se pintan las que
// tienen tours ese día. Los textos salen del diccionario `boardDay`
// (period.FULLDAY.title…); si no existen todavía se usan estos de reserva.
type Period = TourPeriod;
const PERIOD_ORDER: Period[] = ["FULLDAY", "AM", "PM", "NT"];

const PERIOD_META: Record<
  Period,
  { icon: LucideIcon; title: string; hint: string; tone: string }
> = {
  FULLDAY: {
    icon: Sun,
    title: "Fullday",
    hint: "Día completo",
    tone: "text-primary bg-primary/10",
  },
  AM: {
    icon: Sunrise,
    title: "AM",
    hint: "Mañana",
    tone: "text-amber-500 bg-amber-500/10",
  },
  PM: {
    icon: Sunset,
    title: "PM",
    hint: "Tarde",
    tone: "text-orange-500 bg-orange-500/10",
  },
  NT: {
    icon: Clock,
    title: "Sin franja",
    hint: "Sin hora definida",
    tone: "text-base-content/60 bg-base-content/10",
  },
};

function periodOf(e: CalendarEvent): Period {
  return normalizePeriod(e.meta?.period as string | undefined);
}

// ─── AJUSTES DE LA TARJETA ──────────────────────────────────────────────────
// Línea fina que separa la cabecera del bloque de guías. Es una constante para
// poder cambiarle el color (p. ej. al degradado rosa) tocando solo esta línea.
const CARD_DIVIDER = "bg-white/35";

type RespondState = "accepted" | "rejected";

// ─── GUÍAS DE LA TARJETA ────────────────────────────────────────────────────
interface GuideEntry {
  key: string;
  guide: GuideRef;
  assignment?: SlotAssignment;
  /** null = lead; 1..3 = back-up n */
  backup: number | null;
}

function guideEntries(event: CalendarEvent): GuideEntry[] {
  const m = (event.meta ?? {}) as Record<string, unknown>;
  const assignments = (m.assignments ?? {}) as Partial<
    Record<string, SlotAssignment>
  >;
  const slots: { key: string; slot: string; backup: number | null }[] = [
    { key: "guideLead", slot: "guide_lead_id", backup: null },
    { key: "backup1", slot: "backup_1_id", backup: 1 },
    { key: "backup2", slot: "backup_2_id", backup: 2 },
    { key: "backup3", slot: "backup_3_id", backup: 3 },
  ];
  const out: GuideEntry[] = [];
  for (const s of slots) {
    const guide = m[s.key] as GuideRef | null | undefined;
    if (guide) {
      out.push({
        key: s.key,
        guide,
        assignment: assignments[s.slot],
        backup: s.backup,
      });
    }
  }
  return out;
}

// Círculo con la foto del guía o, si no tiene, su inicial.
function GuideAvatar({ name, url }: { name: string; url?: string | null }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);

  return (
    <span className="w-5 h-5 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-white/25 ring-1 ring-white/40 text-[10px] font-bold leading-none">
      {url && !broken ? (
        <img
          src={url}
          alt=""
          className="w-full h-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}

// Reloj amarillo = pendiente · palomita verde = confirmado. Solo icono.
function AssignmentDot({ status }: { status: SlotAssignment["status"] }) {
  const { t } = useTranslation("boardDay");
  if (status === "accepted") {
    return (
      <span
        title={t("guides.accepted", { defaultValue: "Confirmado" })}
        className="w-4 h-4 rounded-full bg-emerald-500 text-white ring-1 ring-white/80 flex items-center justify-center shrink-0"
      >
        <Check size={10} strokeWidth={3.5} />
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span
        title={t("guides.pending", { defaultValue: "Pendiente" })}
        className="w-4 h-4 rounded-full bg-amber-400 text-amber-950 ring-1 ring-white/80 flex items-center justify-center shrink-0"
      >
        <Clock size={10} strokeWidth={3} />
      </span>
    );
  }
  return null;
}

// ─── TARJETA EVENTO ─────────────────────────────────────────────────────────
function EventCard({
  event,
  isPast,
  noGuide,
  isAdmin,
  currentGuideId,
  avatars,
  responded,
  busyId,
  onSelect,
  onConfirm,
  onReject,
}: {
  event: CalendarEvent;
  isPast: boolean;
  /** Tour sin guía (solo se pasa true a la admin): pinta el triángulo y oculta el pax. */
  noGuide: boolean;
  isAdmin: boolean;
  currentGuideId: string | null;
  avatars: Record<string, string | null>;
  responded: Record<string, RespondState>;
  busyId: string | null;
  onSelect: () => void;
  onConfirm: (assignmentId: string) => void;
  onReject: (assignmentId: string) => void;
}) {
  const { t } = useTranslation("boardDay");
  const pax = (event.meta?.pax as number) ?? 0;
  const providerName = (event.meta?.providerName as string | null) ?? null;
  const sheetSource = (event.meta?.sheetSource as string | null) ?? null;
  const operatorName =
    (event.meta?.operatorName as string | null) ?? t("card.noOperator");
  // Idioma del tour (ya con Español por defecto para Visolume, ver adapter).
  const language = (event.meta?.language as string | null | undefined) ?? null;
  const showFlag = hasLanguageFlag(language);
  // Estado del tour (Pendiente / Confirmado / Cancelado / Finalizado).
  // Si el evento no lo trae, simplemente no se pinta.
  const status = (event.meta?.status as string | undefined) ?? null;
  const color = eventProviderColor(event.meta);

  const entries = guideEntries(event);
  const tourClosed = status === "Cancelado" || status === "Finalizado";

  return (
    <div
      className={[
        "rounded-2xl flex flex-col w-full text-left shadow-xs hover:shadow-md",
        "transition-all relative overflow-hidden text-white",
        isPast ? "opacity-60 hover:opacity-80" : "shadow-md",
      ].join(" ")}
      style={providerCardStyle(
        providerName,
        color,
        sheetSource,
        eventProviderGradient(event.meta),
      )}
    >
      {/* ── Cabecera: abre el tour ── */}
      <button
        onClick={onSelect}
        className="cursor-pointer disabled:cursor-not-allowed px-4 pt-3 pb-2.5 flex flex-col gap-1.5 w-full min-h-[68px] text-left active:scale-[0.98] hover:brightness-110 transition-all"
      >
        <div
          className={[
            "flex items-center justify-between gap-3 w-full",
            noGuide ? "pr-6" : "",
          ].join(" ")}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {/* Bandera según el idioma del tour. Sin idioma (o desconocido) no
                se pinta nada: ya no se asume España. */}
            {showFlag && (
              <span className="w-6 h-6 rounded-full overflow-hidden shrink-0 flex border border-white/20">
                <LanguageFlag
                  language={language}
                  className="w-full h-full"
                  cover
                  max={1}
                />
              </span>
            )}
            <span className="text-sm font-bold truncate">{operatorName}</span>
          </div>

          {pax > 0 && !noGuide && (
            <span
              className={[
                "text-sm font-bold shrink-0",
                isPast ? "opacity-40" : "opacity-90",
              ].join(" ")}
            >
              {t("card.pax", { pax })}
            </span>
          )}
        </div>

        {/* Tipo de tour ... estado (esquina inferior derecha).
            El aro blanco evita que se pierda sobre tarjetas verdes. */}
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={[
              "text-xs truncate min-w-0 flex-1",
              showFlag ? "pl-[34px]" : "",
              isPast ? "opacity-40" : "opacity-80",
            ].join(" ")}
          >
            {event.tour}
          </span>

          {status && (
            <TourStatusBadge
              status={status}
              size="sm"
              className="ring-1 ring-white/80"
            />
          )}
        </div>
      </button>

      {/* ── Línea fina, sin tocar los bordes ── */}
      <div className={`h-px mx-4 rounded-full ${CARD_DIVIDER}`} />

      {/* ── Guías asignados ── */}
      <div
        onClick={onSelect}
        className="px-4 pt-2.5 pb-3 flex flex-col gap-2 cursor-pointer"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.08em] opacity-70">
          {t("guides.title", { defaultValue: "Guías asignados" })}
        </span>

        {entries.length === 0 ? (
          <span className="text-xs italic opacity-80">
            {t("guides.none", {
              defaultValue: "No hay guías asignados a este tour",
            })}
          </span>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.map((en) => {
              const a = en.assignment;
              const mine = !!currentGuideId && en.guide.id === currentGuideId;
              const done = a ? responded[a.id] : undefined;
              const canRespond =
                mine &&
                a?.status === "pending" &&
                !done &&
                !isPast &&
                !tourClosed;
              const busy = !!a && busyId === a.id;

              return (
                <li key={en.key} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <GuideAvatar
                      name={en.guide.name}
                      url={avatars[en.guide.id]}
                    />
                    <span className="text-[13px] font-semibold truncate min-w-0">
                      {en.guide.name}
                    </span>
                    {en.backup !== null && (
                      <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-white/20 ring-1 ring-white/30 shrink-0">
                        {t("guides.backup", {
                          n: en.backup,
                          defaultValue: "BACK-UP {{n}}",
                        })}
                      </span>
                    )}
                    {isAdmin && a && <AssignmentDot status={a.status} />}
                  </div>

                  {canRespond && a && (
                    <div className="flex items-center gap-2">
                      <button
                        disabled={busy}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onConfirm(a.id);
                        }}
                        className="cursor-pointer disabled:cursor-not-allowed flex-1 h-10 md:h-8 rounded-xl bg-white text-emerald-700 text-[13px] font-bold shadow-sm active:scale-[0.97] transition disabled:opacity-60 [text-shadow:none]"
                      >
                        {t("guides.confirm", { defaultValue: "Confirmar" })}
                      </button>
                      <button
                        disabled={busy}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onReject(a.id);
                        }}
                        className="cursor-pointer disabled:cursor-not-allowed flex-1 h-10 md:h-8 rounded-xl border border-white/90 text-white text-[13px] font-bold active:scale-[0.97] hover:bg-white/10 transition disabled:opacity-60"
                      >
                        {t("guides.reject", { defaultValue: "Rechazar" })}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {noGuide && <NoGuideCorner size={50} />}
    </div>
  );
}

// ─── AVISO TIPO TOAST ───────────────────────────────────────────────────────
// Aparece abajo, se cierra solo a los 3,5 s o con la X.
interface ToastData {
  id: number;
  kind: "success" | "reject" | "error";
  text: string;
}

function ActionToast({
  toast,
  onClose,
}: {
  toast: ToastData | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, 3500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const Icon = toast.kind === "success" ? CheckCircle2 : XCircle;
  const tone =
    toast.kind === "success"
      ? "text-emerald-500"
      : toast.kind === "reject"
        ? "text-slate-500"
        : "text-red-500";

  return createPortal(
    <div className="fixed inset-x-0 bottom-24 md:bottom-8 z-[80] flex justify-center px-4 pointer-events-none">
      <div
        role="status"
        className="pointer-events-auto flex items-center gap-3 max-w-sm w-full rounded-2xl bg-white text-slate-800 shadow-2xl ring-1 ring-black/5 pl-4 pr-2 py-3 animate-[toastIn_.22s_ease-out]"
      >
        <Icon size={22} className={`shrink-0 ${tone}`} />
        <span className="text-sm font-semibold flex-1">{toast.text}</span>
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="cursor-pointer disabled:cursor-not-allowed w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 active:scale-95 transition"
        >
          <X size={16} />
        </button>
      </div>
      <style>{`@keyframes toastIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
    </div>,
    document.body,
  );
}

// ─── MODAL DE CONFIRMACIÓN (rechazar) ───────────────────────────────────────
// Propio de la app, no el confirm() del navegador. Pantalla completa en móvil,
// centrado en escritorio.
function RejectModal({
  event,
  busy,
  onCancel,
  onConfirm,
}: {
  event: CalendarEvent | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation("boardDay");

  useEffect(() => {
    if (!event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [event, busy, onCancel]);

  if (!event) return null;

  const operator = (event.meta?.operatorName as string | null) ?? null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex md:items-center md:justify-center md:p-6 bg-black/50 backdrop-blur-[2px]"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-col w-full h-full md:h-auto md:max-w-sm bg-base-100 [html[data-theme='light']_&]:bg-white md:rounded-3xl shadow-2xl px-6 pt-6 pb-8 md:pb-6"
      >
        <button
          onClick={onCancel}
          disabled={busy}
          aria-label="Cerrar"
          className="cursor-pointer disabled:cursor-not-allowed absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-base-content/10 transition"
        >
          <X size={20} />
        </button>

        <div className="flex-1 md:flex-none flex flex-col items-center justify-center text-center gap-3">
          <span className="w-14 h-14 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center">
            <XCircle size={30} />
          </span>
          <h3 className="text-lg font-extrabold">
            {t("rejectModal.title", { defaultValue: "¿Rechazar este tour?" })}
          </h3>
          <p className="text-sm opacity-70 max-w-[18rem]">
            {t("rejectModal.body", {
              defaultValue:
                "Dejarás de estar asignado y la coordinadora será avisada.",
            })}
          </p>
          <div className="mt-1 rounded-xl bg-base-content/5 px-4 py-2.5 text-sm">
            <div className="font-bold">{operator ?? event.tour}</div>
            <div className="text-xs opacity-60">
              {event.date} · {event.time}
              {operator ? ` · ${event.tour}` : ""}
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse md:flex-row gap-2 mt-6">
          <button
            onClick={onCancel}
            disabled={busy}
            className="cursor-pointer disabled:cursor-not-allowed btn btn-ghost md:flex-1 rounded-xl h-12 md:h-10 min-h-0 border border-base-content/15"
          >
            {t("rejectModal.back", { defaultValue: "Volver" })}
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="cursor-pointer disabled:cursor-not-allowed btn btn-error md:flex-1 rounded-xl h-12 md:h-10 min-h-0"
          >
            {busy ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              t("rejectModal.confirm", { defaultValue: "Sí, rechazar" })
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── CABECERA DE FRANJA ─────────────────────────────────────────────────────
// Banda horizontal pegada arriba al hacer scroll (sticky): así, aunque el día
// tenga muchos tours, siempre se ve a qué franja pertenecen los que se tienen
// delante. Icono + nombre + descripción, contador a la derecha y una línea fina
// que la separa de los tours.
function PeriodHeader({ period, count }: { period: Period; count: number }) {
  const { t } = useTranslation("boardDay");
  const { icon: Icon, title, hint, tone } = PERIOD_META[period];

  return (
    <div className="sticky top-0 z-10 bg-base-100/95 backdrop-blur-sm [html[data-theme='light']_&]:bg-white/95">
      <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
        <span
          className={[
            "w-7 h-7 rounded-full flex items-center justify-center shrink-0",
            tone,
          ].join(" ")}
        >
          <Icon size={15} strokeWidth={2.4} />
        </span>

        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-[13px] font-extrabold uppercase tracking-wide">
            {t(`period.${period}.title`, { defaultValue: title })}
          </span>
          <span className="text-[11px] opacity-45 truncate">
            {t(`period.${period}.hint`, { defaultValue: hint })}
          </span>
        </div>

        <span className="ml-auto text-[11px] font-bold tabular-nums rounded-full bg-base-content/10 px-2 py-0.5 shrink-0">
          {count}
        </span>
      </div>

      <div className="h-px mx-3 bg-gradient-to-r from-base-content/20 via-base-content/10 to-transparent" />
    </div>
  );
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────
export default function BoardDay({
  selectedDate,
  events,
  onSelectEvent,
}: BoardDayProps) {
  const { t, i18n } = useTranslation("boardDay");
  const { isAdmin } = useAuth();
  const todayStr = getTodayStr();
  const [y, m, d] = selectedDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const isToday = selectedDate === todayStr;
  const isPast = selectedDate < todayStr;

  const dayLabel = date.toLocaleDateString(i18n.language, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const dayEvents = events.filter((e) => e.date === selectedDate);

  // Guía de la cuenta actual. OJO: guides.id NO es profiles.id (guides.user_id
  // enlaza con el perfil), así que se pregunta a la BD con current_guide_id,
  // igual que hace EventBody. Una sola vez por pantalla. También la admin: si
  // hace tours, es guía y debe poder confirmar / rechazar los suyos.
  const [currentGuideId, setCurrentGuideId] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchCurrentGuideId()
      .then((id) => !cancelled && setCurrentGuideId(id))
      .catch(() => !cancelled && setCurrentGuideId(null));
    return () => {
      cancelled = true;
    };
  }, []);

  // Fotos de los guías del día (una sola consulta para todas las tarjetas).
  const guideIds = dayEvents.flatMap((e) =>
    guideEntries(e).map((g) => g.guide.id),
  );
  const avatars = useGuideAvatars(guideIds);

  // Dentro de cada franja: primero los tours de la guía logueada, luego por hora.
  const iAmIn = (e: CalendarEvent): boolean =>
    !!currentGuideId &&
    ((e.meta?.tourGuides as { id: string }[] | undefined) ?? []).some(
      (g) => g.id === currentGuideId,
    );

  // ── Confirmar / rechazar desde el tablero ──────────────────────────────
  // El resto se actualiza solo: el Realtime de tour_assignments recarga los
  // tours (useSupabaseEvents), así que no hace falta pasar ningún refetch.
  const [responded, setResponded] = useState<Record<string, RespondState>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{
    assignmentId: string;
    event: CalendarEvent;
  } | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  async function respond(assignmentId: string, accept: boolean) {
    setBusyId(assignmentId);
    try {
      await respondToAssignment(assignmentId, accept);
      setResponded((p) => ({
        ...p,
        [assignmentId]: accept ? "accepted" : "rejected",
      }));
      setToast({
        id: Date.now(),
        kind: accept ? "success" : "reject",
        text: accept
          ? t("toast.accepted", { defaultValue: "Tour confirmado con éxito" })
          : t("toast.rejected", { defaultValue: "Tour rechazado" }),
      });
    } catch (err) {
      setToast({
        id: Date.now(),
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : t("toast.error", { defaultValue: "No se pudo completar" }),
      });
    } finally {
      setBusyId(null);
      setRejectTarget(null);
    }
  }

  const sections = PERIOD_ORDER.map((period) => ({
    period,
    tours: dayEvents
      .filter((e) => periodOf(e) === period)
      .sort((a, b) => {
        const mine = Number(iAmIn(b)) - Number(iAmIn(a));
        return mine || a.time.localeCompare(b.time);
      }),
  })).filter((s) => s.tours.length > 0);

  return (
    <div className="flex flex-col h-full overflow-hidden bg-base-100 [html[data-theme='light']_&]:bg-white">
      {/* Subheader */}
      <div className="border-b border-base-content/10 flex-none">
        <div className="flex items-center justify-between px-4 py-3">
          <span
            className={[
              "text-sm font-bold capitalize",
              isToday ? "text-primary" : "opacity-70",
            ].join(" ")}
          >
            {isToday ? t("today", { date: dayLabel }) : dayLabel}
          </span>

          {/* Solo admin y solo móvil (en escritorio ya está en el header) */}
          {isAdmin && (
            <div className="md:hidden">
              <AddTourMenu />
            </div>
          )}
        </div>
      </div>

      {/* Tours del día, en bandas por franja */}
      <div className="flex-1 overflow-y-auto pb-16">
        {sections.length === 0 && (
          <div className="flex flex-col items-center justify-center h-40 gap-2 opacity-30">
            <span className="text-3xl">📅</span>
            <span className="text-sm">{t("empty")}</span>
          </div>
        )}

        {sections.map(({ period, tours }) => (
          <section key={period}>
            <PeriodHeader period={period} count={tours.length} />

            <div className="flex flex-col gap-2 px-3 pt-2.5 pb-3">
              {tours.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  isPast={isPast}
                  noGuide={isAdmin && isTourWithoutGuide(event)}
                  isAdmin={isAdmin}
                  currentGuideId={currentGuideId}
                  avatars={avatars}
                  responded={responded}
                  busyId={busyId}
                  onSelect={() => onSelectEvent(event.id)}
                  onConfirm={(id) => respond(id, true)}
                  onReject={(id) =>
                    setRejectTarget({ assignmentId: id, event })
                  }
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      <RejectModal
        event={rejectTarget?.event ?? null}
        busy={!!busyId}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() =>
          rejectTarget && respond(rejectTarget.assignmentId, false)
        }
      />
      <ActionToast toast={toast} onClose={closeToast} />
    </div>
  );
}
