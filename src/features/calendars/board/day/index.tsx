import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  fetchCurrentGuideId,
  isTourWithoutGuide,
  respondToAssignment,
  type CalendarEvent,
} from "../../../../shared/domain/tours";
import useGuideAvatars from "../../../../shared/hooks/useGuideAvatars";
import { useAuth } from "../../../auth";
import AddTourMenu from "../../add-tour/AddTourMenu";
import { getTodayStr } from "../../../../shared/utils/date";
import ActionToast from "./ActionToast";
import { PERIOD_ORDER } from "./constants";
import EventCard from "./EventCard";
import { guideEntries, periodOf } from "./helpers";
import PeriodHeader from "./PeriodHeader";
import RejectModal from "./RejectModal";
import type { RespondState, ToastData } from "./types";

interface BoardDayProps {
  selectedDate: string;
  events: CalendarEvent[];
  onUploadDocument?: () => void;
  onSelectEvent: (eventId: string) => void;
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
