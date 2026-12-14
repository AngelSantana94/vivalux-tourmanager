import { useState } from "react";
import EventPage from "../events/EventPage";
import { useSupabaseEvents } from "../../../shared/hooks/useSupabaseEvents";
import type { CalendarEvent } from "../../../shared/domain/tours";
import BoardDay from "./day";
import BoardMonth from "./BoardMonth";
import BoardWeek from "./BoardWeek";
import { getTodayStr } from "../../../shared/utils/date";
import { formatHeaderLabel, shiftDate, shiftMonth } from "./calendarDates";
import CalendarHeader from "./CalendarHeader";
import GuideAvailabilityPanel from "./GuideAvailabilityPanel";
import MobileHeader from "./MobileHeader";
import MonthSheet from "./month-sheet";
import { useCalendarFilters } from "./useCalendarFilters";
import { useOpenTourFromIntent } from "./useOpenTourFromIntent";

export type CalendarView = "week" | "day" | "month";

// ─── COMPONENTE ──────────────────────────────────────────────────────────────
function CalendarView() {
  const today = getTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [view, setView] = useState<CalendarView>("week");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  // ── Fuente de datos unificada ────────────────────────────────────────────
  const {
    events,
    loading,
    error,
    refetch,
    updateEvent,
    removeEvent,
    assignGuide,
    unassignGuide,
  } = useSupabaseEvents();

  // ── Filtros ──────────────────────────────────────────────────────────────
  const {
    cities,
    providers,
    operators,
    filteredEvents,
    selectedCity,
    setSelectedCity,
    selectedProvider,
    setSelectedProvider,
    selectedOperator,
    setSelectedOperator,
  } = useCalendarFilters(events);

  // ── Llegada desde una notificación ───────────────────────────────────────
  useOpenTourFromIntent({
    events,
    loading,
    refetch,
    setSelectedDate,
    setSelectedEventId,
  });

  // ── Handlers ─────────────────────────────────────────────────────────────
  function handlePrev() {
    setSelectedDate((d) =>
      view === "month"
        ? shiftMonth(d, -1)
        : shiftDate(d, view === "week" ? -7 : -1),
    );
  }
  function handleNext() {
    setSelectedDate((d) =>
      view === "month"
        ? shiftMonth(d, 1)
        : shiftDate(d, view === "week" ? 7 : 1),
    );
  }
  function handleToday() {
    setSelectedDate(today);
  }

  function handleSelectDate(date: string) {
    setSelectedDate(date);
  }

  function handleDeleteEvent(eventId: string) {
    removeEvent(eventId);
    setSelectedEventId(null);
  }

  const eventsByDate = filteredEvents.reduce<Record<string, CalendarEvent[]>>(
    (acc, e) => {
      if (!acc[e.date]) acc[e.date] = [];
      acc[e.date].push(e);
      return acc;
    },
    {},
  );

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;

  // ── Vista de evento ──
  if (selectedEvent) {
    return (
      <EventPage
        event={selectedEvent}
        onBack={() => setSelectedEventId(null)}
        onDelete={handleDeleteEvent}
        onUpdate={updateEvent}
        onAssignGuide={assignGuide}
        onUnassignGuide={unassignGuide}
      />
    );
  }

  // ── Vista de calendario ──
  return (
    <div className="flex flex-col h-full w-full bg-base-100 ">
      {/* HEADER DESKTOP */}
      <header className="hidden md:block flex-none ">
        <CalendarHeader
          headerLabel={formatHeaderLabel(selectedDate, view)}
          view={view}
          onViewChange={setView}
          onPrev={handlePrev}
          onNext={handleNext}
          onToday={handleToday}
          onRefetch={refetch}
          cities={cities}
          selectedCity={selectedCity}
          onCityChange={setSelectedCity}
          providers={providers}
          selectedProvider={selectedProvider}
          onProviderChange={setSelectedProvider}
          operators={operators}
          selectedOperator={selectedOperator}
          onOperatorChange={setSelectedOperator}
        />
      </header>

      {/* HEADER MÓVIL */}
      <header className="md:hidden flex-none">
        <MobileHeader
          selectedDate={selectedDate}
          onSelectDate={handleSelectDate}
          onPrev={handlePrev}
          onNext={handleNext}
          eventsByDate={eventsByDate}
        />
      </header>

      {/* Banner de error */}
      {error && (
        <div className="flex items-center justify-between px-4 py-2 bg-error/10 border-b border-error/20 text-sm text-error flex-none">
          <span>Error cargando eventos: {error}</span>
          <button onClick={refetch} className="btn btn-xs btn-ghost text-error">
            Reintentar
          </button>
        </div>
      )}

      {/* CUERPO */}
      <div className="flex flex-1 overflow-hidden bg-base-100 [html[data-theme='light']_&]:bg-white">
        {/* Lateral — en la vista Mes se oculta para dar todo el ancho a la hoja */}
        {view !== "month" && (
          <aside className="hidden md:flex md:flex-col w-[270px] shrink-0 border-r border-base-content/10 overflow-y-auto bg-base-100 [html[data-theme='light']_&]:bg-white p-2 gap-3">
            <BoardMonth
              selectedDate={selectedDate}
              onSelectDate={handleSelectDate}
              eventsByDate={eventsByDate}
            />
            <GuideAvailabilityPanel
              selectedDate={selectedDate}
              events={events}
            />
          </aside>
        )}

        {/* Main */}
        <main className="flex-1 overflow-hidden relative">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-base-100/70 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-3">
                <span className="loading loading-spinner loading-md text-primary" />
                <span className="text-sm opacity-50">Cargando eventos...</span>
              </div>
            </div>
          )}

          {/* MÓVIL: siempre BoardDay */}
          <div className="md:hidden h-full overflow-hidden">
            <BoardDay
              selectedDate={selectedDate}
              events={filteredEvents}
              onSelectEvent={setSelectedEventId}
            />
          </div>

          {/* DESKTOP — BoardWeek */}
          <div
            className={[
              "hidden h-full overflow-hidden p-2",
              view === "week" ? "md:block" : "",
            ].join(" ")}
          >
            <div className="h-full bg-base-100 border border-base-content/10 rounded-xl shadow-xs overflow-hidden">
              <BoardWeek
                selectedDate={selectedDate}
                events={filteredEvents}
                onSelectEvent={setSelectedEventId}
              />
            </div>
          </div>

          {/* DESKTOP — MES (hoja de coordinación) */}
          <div
            className={[
              "hidden h-full overflow-hidden p-2",
              view === "month" ? "md:block" : "",
            ].join(" ")}
          >
            <MonthSheet
              selectedDate={selectedDate}
              events={filteredEvents}
              allEvents={events}
              onSelectDate={handleSelectDate}
              onSelectEvent={setSelectedEventId}
              onUpdate={updateEvent}
              onAssignGuide={assignGuide}
              onUnassignGuide={unassignGuide}
            />
          </div>

          {/* DESKTOP — BoardDay */}
          <div
            className={[
              "hidden h-full overflow-hidden p-2 ",
              view === "day" ? "md:block" : "",
            ].join(" ")}
          >
            <div className="h-full bg-base-100 border border-base-content/10 rounded-xl shadow-xs overflow-hidden">
              <BoardDay
                selectedDate={selectedDate}
                events={filteredEvents}
                onSelectEvent={setSelectedEventId}
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default CalendarView;
