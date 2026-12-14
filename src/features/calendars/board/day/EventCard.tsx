import { useTranslation } from "react-i18next";
import {
  TourStatusBadge,
  eventProviderColor,
  eventProviderGradient,
  providerCardStyle,
  type CalendarEvent,
} from "../../../../shared/domain/tours";
import LanguageFlag, {
  hasLanguageFlag,
} from "../../../../shared/ui/LanguageFlag";
import NoGuideCorner from "../NoGuideCorner";
import AssignmentDot from "./AssignmentDot";
import { CARD_DIVIDER } from "./constants";
import GuideBubble from "./GuideBubble";
import { guideEntries } from "./helpers";
import type { RespondState } from "./types";

// ─── TARJETA EVENTO ─────────────────────────────────────────────────────────
export default function EventCard({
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
                    <GuideBubble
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
