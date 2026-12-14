import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { CalendarEvent } from "./CreateEventModal";
// Ajusta la ruta si la carpeta de EventBody / EventPage se llama distinto.
import LanguageFlag, { hasLanguageFlag } from "./Events/LanguageFlag";
import {
  eventProviderColor,
  eventProviderGradient,
  providerCardStyle,
} from "./ProviderColors";
import { TourStatusBadge } from "./TourStatusBadge";
import NoGuideCorner from "./NoGuideCorner";
import {
  buildOperatorActivity,
  compareBoardTours,
  fetchIsAdmin,
  isTourWithoutGuide,
  normalizePeriod,
  periodShortLabel,
  saveBoardOrder,
  type TourPeriod,
} from "./Services/Supabase.adapter";
import SortableTour from "./SortableTour";

interface BoardWeekProps {
  selectedDate: string;
  events: CalendarEvent[];
  onCreateEvent?: () => void;
  onSelectEvent: (eventId: string) => void;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function getWeekDates(anchorStr: string): string[] {
  const cleanStr = anchorStr ? anchorStr.slice(0, 10) : getTodayStr();
  const [y, m, d] = cleanStr.split("-").map(Number);
  const anchor = new Date(y, m - 1, d);
  const dow = anchor.getDay();
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - ((dow + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  });
}

// Claves del diccionario (lun → dom). Los textos viven en boardWeek.json.
const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

// Franjas manuales (columna `period` en `tours`, la pone la coordinadora):
// FULLDAY (se muestra como "Full") va arriba del todo, luego AM, PM y NT.
type Period = TourPeriod;
const PERIOD_ORDER: Period[] = ["FULLDAY", "AM", "PM", "NT"];

function periodOf(e: CalendarEvent): Period {
  return normalizePeriod(e.meta?.period as string | undefined);
}

// ─── TARJETA EVENTO ─────────────────────────────────────────────────────────
function EventCard({
  event,
  isPast,
  noGuide,
  onSelect,
}: {
  event: CalendarEvent;
  isPast: boolean;
  /** Tour sin guía (solo se pasa true a la admin): pinta el triángulo y oculta el pax. */
  noGuide: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation("boardWeek");
  const pax = (event.meta?.pax as number) ?? 0;
  const operatorName = (event.meta?.operatorName as string | null) ?? null;
  // Estado del tour (Pendiente / Confirmado / Cancelado / Finalizado).
  // Si el evento no lo trae, simplemente no se pinta el icono.
  const status = (event.meta?.status as string | undefined) ?? null;
  const color = eventProviderColor(event.meta);
  const providerName = (event.meta?.providerName as string | null) ?? null;
  // Idioma del tour (ya con Español por defecto para Visolume, ver adapter).
  const language = (event.meta?.language as string | null | undefined) ?? null;
  // Sheet de origen: los tours de Bruselas llevan un degradado rosa crema.
  const sheetSource = (event.meta?.sheetSource as string | null) ?? null;

  return (
    <button
      onClick={onSelect}
      className={[
        "rounded-xl px-2.5 py-2 w-full max-w-full min-h-[62px] overflow-hidden flex flex-col justify-between gap-1.5",
        "active:scale-[0.98] transition-all text-left relative shadow-xs hover:shadow-md text-white",
        isPast ? "opacity-60 hover:opacity-80" : "hover:brightness-110",
      ].join(" ")}
      style={providerCardStyle(
        providerName,
        color,
        sheetSource,
        eventProviderGradient(event.meta),
      )}
      title={operatorName ?? t("card.unknownOperator")}
    >
      {/* Línea 1, de izquierda a derecha: bandera · operador ... pax (si hay) */}
      <div
        className={[
          "flex items-center justify-between gap-1 w-full",
          noGuide ? "pr-3" : "",
        ].join(" ")}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {/* Bandera según el idioma del tour. Sin idioma (o desconocido) no
              se pinta nada: ya no se asume España. */}
          {hasLanguageFlag(language) && (
            <span className="w-3.5 h-3.5 rounded-full overflow-hidden shrink-0 flex">
              <LanguageFlag
                language={language}
                className="w-full h-full"
                cover
                max={1}
              />
            </span>
          )}
          <span className="text-[10px] font-bold leading-tight truncate">
            {operatorName ?? t("card.noOperator")}
          </span>
        </div>

        {pax > 0 && !noGuide && (
          <span className="text-[9.5px] font-semibold shrink-0 ml-auto opacity-90">
            {t("card.pax", { pax })}
          </span>
        )}
      </div>

      {/* Línea 2: tipo de tour ... estado (esquina inferior derecha).
          El aro blanco evita que el icono se pierda sobre tarjetas verdes. */}
      <div className="flex items-center justify-between gap-1.5 w-full">
        <span className="text-[10.5px] font-medium truncate block leading-tight opacity-85 min-w-0 flex-1">
          {event.tour}
        </span>

        {status && (
          <TourStatusBadge
            status={status}
            iconOnly
            size="sm"
            className="ring-1 ring-white/80"
          />
        )}
      </div>

      {noGuide && <NoGuideCorner size={36} />}
    </button>
  );
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────
export default function BoardWeek({
  selectedDate,
  events,
  onSelectEvent,
}: BoardWeekProps) {
  const { t } = useTranslation("boardWeek");
  const todayStr = getTodayStr();
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  // Solo la coordinadora puede reordenar.
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    fetchIsAdmin()
      .then(setIsAdmin)
      .catch(() => setIsAdmin(false));
  }, []);

  // Orden manual aplicado al instante, antes de que el padre recargue.
  const [override, setOverride] = useState<Record<string, number>>({});
  // Celda (fecha|franja) del tour que se está arrastrando.
  const [activeCell, setActiveCell] = useState<string | null>(null);

  // Actividad por operador: con TODOS los eventos, no solo la semana visible.
  const activity = useMemo(() => buildOperatorActivity(events), [events]);

  const weekEvents = useMemo(
    () =>
      events
        .map((e) => ({
          ...e,
          cleanDate: e.date ? e.date.slice(0, 10) : "",
          meta:
            override[e.id] !== undefined
              ? { ...e.meta, boardOrder: override[e.id] }
              : e.meta,
        }))
        .filter((e) => weekDates.includes(e.cleanDate)),
    [events, weekDates, override],
  );

  // Cada celda (fecha|franja) ya ordenada, y qué celda tiene cada tour.
  const { cells, cellOf } = useMemo(() => {
    const cells = new Map<string, typeof weekEvents>();
    const cellOf = new Map<string, string>();
    for (const e of weekEvents) {
      const key = `${e.cleanDate}|${periodOf(e)}`;
      cellOf.set(e.id, key);
      const list = cells.get(key) ?? [];
      list.push(e);
      cells.set(key, list);
    }
    for (const list of cells.values()) {
      list.sort((a, b) => compareBoardTours(a, b, activity));
    }
    return { cells, cellOf };
  }, [weekEvents, activity]);

  const periodsPresent = PERIOD_ORDER.filter((p) =>
    weekEvents.some((e) => periodOf(e) === p),
  );

  const sensors = useSensors(
    // distance: el click simple sigue abriendo el tour
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    // móvil: pulsación larga, así el scroll no se rompe
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 6 },
    }),
  );

  // Solo compite con tarjetas de su misma celda: no puede cambiar de franja
  // ni de día. Si lo suelta fuera, cae en la posición más cercana de su celda.
  const collisionDetection: CollisionDetection = (args) =>
    closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => cellOf.get(String(c.id)) === activeCell,
      ),
    });

  function handleDragStart({ active }: DragStartEvent) {
    setActiveCell(cellOf.get(String(active.id)) ?? null);
  }

  async function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveCell(null);
    if (!isAdmin || !over || active.id === over.id) return;

    const key = cellOf.get(String(active.id));
    if (!key || key !== cellOf.get(String(over.id))) return;

    const list = cells.get(key) ?? [];
    const from = list.findIndex((e) => e.id === active.id);
    const to = list.findIndex((e) => e.id === over.id);
    if (from < 0 || to < 0) return;

    const next = arrayMove(list, from, to);
    const prev = override;

    // Optimista: se ve al instante
    setOverride((o) => {
      const copy = { ...o };
      next.forEach((e, i) => {
        copy[e.id] = i;
      });
      return copy;
    });

    try {
      await saveBoardOrder(next.map((e) => e.id));
    } catch (err) {
      setOverride(prev); // revierte si falla
      alert(err instanceof Error ? err.message : "No se pudo guardar el orden");
    }
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-base-100 [html[data-theme='light']_&]:bg-white">
      <div
        className="grid border-b border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white flex-none"
        style={{ gridTemplateColumns: "72px repeat(7, minmax(0, 1fr))" }}
      >
        <div className="h-12 border-r border-base-content/5 flex items-center justify-center">
          <span className="text-[9px] font-bold opacity-25 uppercase tracking-widest">
            {t("period")}
          </span>
        </div>
        {weekDates.map((date, i) => {
          const dayNum = parseInt(date.split("-")[2]);
          const isToday = date === todayStr;
          return (
            <div
              key={date}
              className={[
                "h-12 flex flex-col items-center justify-center border-r border-base-content/5 last:border-r-0",
                isToday ? "bg-primary/5" : "",
              ].join(" ")}
            >
              <span className="text-[9px] font-semibold opacity-40 uppercase tracking-wider">
                {t(`days.${DAY_KEYS[i]}`)}
              </span>
              <span
                className={[
                  "text-base font-black leading-tight",
                  isToday ? "text-primary" : "opacity-80",
                ].join(" ")}
              >
                {dayNum}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto">
        {weekEvents.length === 0 && (
          <div className="flex flex-col items-center justify-center h-40 gap-2 opacity-25">
            <span className="text-3xl">📅</span>
            <span className="text-sm">{t("empty")}</span>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveCell(null)}
        >
          {periodsPresent.map((period) => (
            <div
              key={period}
              className="grid border-b border-base-content/5 last:border-b-0"
              style={{ gridTemplateColumns: "72px repeat(7, minmax(0, 1fr))" }}
            >
              <div className="flex flex-col items-center justify-center border-r border-base-content/5 bg-base-200/10 py-2 px-1">
                <span className="text-[11px] font-bold opacity-80">
                  {periodShortLabel(period)}
                </span>
              </div>

              {weekDates.map((date) => {
                const cellEvents = cells.get(`${date}|${period}`) ?? [];
                const isToday = date === todayStr;
                const isPast = date < todayStr;

                return (
                  <div
                    key={date}
                    className={[
                      "border-r border-base-content/5 last:border-r-0 p-1.5 flex flex-col gap-1 bg-base-100 [html[data-theme='light']_&]:bg-white",
                      isToday ? "bg-primary/5" : "",
                    ].join(" ")}
                    style={{ minHeight: "60px" }}
                  >
                    <SortableContext
                      items={cellEvents.map((e) => e.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {cellEvents.map((e) => (
                        <SortableTour key={e.id} id={e.id} disabled={!isAdmin}>
                          <EventCard
                            event={e}
                            isPast={isPast}
                            noGuide={isAdmin && isTourWithoutGuide(e)}
                            onSelect={() => onSelectEvent(e.id)}
                          />
                        </SortableTour>
                      ))}
                    </SortableContext>
                  </div>
                );
              })}
            </div>
          ))}
        </DndContext>
      </div>
    </div>
  );
}