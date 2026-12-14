import { useMemo, useState } from "react";
import { ArrowLeft, Info, Loader2, X } from "lucide-react";
import type { AvailabilityStatus } from "../../../shared/domain/availability";
import useIsMobile from "../../../shared/hooks/useIsMobile";
import { getTodayStr } from "../../../shared/utils/date";
import { AvailabilityPickerModal, DayNoteModal } from "../../availability";
import { useAuth } from "../../auth";
import { getCalendarDays } from "./calendar.utils";
import { SURFACE } from "./constants";
import AvailabilityHeader from "./AvailabilityHeader";
import DayEventsModal from "./DayEventsModal";
import DetailHeader from "./DetailHeader";
import GuideNotesBoxes from "./GuideNotesBoxes";
import { computeAvailabilityStats } from "./helpers";
import MonthCalendar from "./MonthCalendar";
import MonthNotesSection from "./MonthNotesSection";
import NoteBubble from "./NoteBubble";
import NoteDayPickerModal from "./NoteDayPickerModal";
import ProfileCard from "./ProfileCard";
import TourEventView from "./TourEventView";
import { useGuideMonthAvailability } from "./useGuideMonthAvailability";
import { useGuideMonthStats } from "./useGuideMonthStats";
import { useGuideMonthTours } from "./useGuideMonthTours";
import { useGuideNotes } from "./useGuideNotes";
import { useGuideProfile } from "./useGuideProfile";
import { useLongPress } from "./useLongPress";
import { useMonthNavigation } from "./useMonthNavigation";
import { useNoteBubble } from "./useNoteBubble";
import { useProfileEditor } from "./useProfileEditor";

interface GuideDetailViewProps {
  guideId: string;
  onBack: () => void;
}

// Perfil del guía: solo compone. Los datos y acciones viven en los hooks
// `use*` de esta carpeta; cada bloque visual, en su propio archivo.
export default function GuideDetailView({
  guideId,
  onBack,
}: GuideDetailViewProps) {
  const { isAdmin } = useAuth();
  const isMobile = useIsMobile();
  const today = useMemo(() => getTodayStr(), []);

  const profile = useGuideProfile(guideId, isAdmin);
  const editor = useProfileEditor(profile.guide, profile.updateGuide);

  const bubble = useNoteBubble();
  const nav = useMonthNavigation(bubble.hide);
  const { year, month } = nav.calendarDate;

  const availability = useGuideMonthAvailability(guideId, year, month);
  const tours = useGuideMonthTours(guideId, year, month);
  const notes = useGuideNotes(guideId, year, month, profile.setError);
  const monthStats = useGuideMonthStats(guideId, year, month);

  // Selector de disponibilidad / bloqueo, selector de día para una nota, modal
  // de un día (solo móvil), día cuya nota se edita y tour abierto desde una
  // tarjeta (EventPage se pinta en lugar del perfil, pero el perfil sigue
  // montado: al volver se conserva el mes que se estaba viendo).
  const [pickerMode, setPickerMode] = useState<AvailabilityStatus | null>(null);
  const [notePickerOpen, setNotePickerOpen] = useState(false);
  const [dayModal, setDayModal] = useState<string | null>(null);
  const [noteDay, setNoteDay] = useState<string | null>(null);
  const [openTourId, setOpenTourId] = useState<string | null>(null);

  const longPress = useLongPress(setNoteDay);

  const calendarDays = useMemo(() => getCalendarDays(year, month), [year, month]);
  const availabilityStats = useMemo(
    () => computeAvailabilityStats(availability.availability),
    [availability.availability],
  );

  async function saveNote(date: string, text: string) {
    await notes.saveNote(date, text);
    setNoteDay(null);
  }

  const { guide } = profile;

  if (profile.loading) {
    return (
      <div className="flex h-full min-h-[500px] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-base-content/50">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-sm">Cargando guía...</span>
        </div>
      </div>
    );
  }

  if (!guide) {
    return (
      <div className="flex h-full min-h-[500px] flex-col items-center justify-center gap-4">
        <div className="rounded-full bg-error/10 p-4 text-error">
          <Info className="h-6 w-6" />
        </div>

        <p className="text-sm text-base-content/60">
          {profile.error ?? "No se encontró el guía."}
        </p>

        {/* Volver a la lista de guías: solo tiene sentido para el admin */}
        {isAdmin && (
          <button type="button" onClick={onBack} className="btn btn-sm btn-ghost">
            <ArrowLeft className="h-4 w-4" />
            Volver
          </button>
        )}
      </div>
    );
  }

  const dayModalTours = dayModal ? (tours.toursByDate[dayModal] ?? []) : [];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-base-200/30">
      {/* Con un tour abierto el perfil se oculta (sigue montado, no pierde el
          mes ni lo que se estaba editando). */}
      <div className={openTourId ? "hidden" : "contents"}>
        {isAdmin && <DetailHeader name={guide.name} onBack={onBack} />}

        {profile.error && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-error/20 bg-error/5 px-4 py-2 text-sm text-error md:px-6">
            <span>{profile.error}</span>

            <button
              type="button"
              onClick={() => profile.setError(null)}
              className="btn btn-xs btn-ghost text-error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-auto pb-6 pt-3 md:p-6">
          <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 px-3 md:px-0 lg:grid-cols-3">
              <ProfileCard
                guide={guide}
                editor={editor}
                saving={profile.saving}
                role={profile.role}
                canEditRole={isAdmin && !!guide.user_id}
                roleSaving={profile.roleSaving}
                roleError={profile.roleError}
                onRoleChange={(next) => void profile.changeRole(next)}
                onSetRadios={(n) => void profile.setRadios(n)}
              />

              <GuideNotesBoxes
                guide={guide}
                editor={editor}
                saving={profile.saving}
              />
            </div>

            <section
              className={`border-y border-base-content/10 shadow-sm md:rounded-3xl md:border ${SURFACE}`}
            >
              <AvailabilityHeader
                guideName={guide.name}
                stats={availabilityStats}
                onOpenPicker={setPickerMode}
                onOpenNotePicker={() => setNotePickerOpen(true)}
              />

              <MonthCalendar
                calendarDate={nav.calendarDate}
                days={calendarDays}
                today={today}
                isMobile={isMobile}
                availability={availability.availability}
                loading={availability.loading}
                error={availability.error}
                onRetry={() => void availability.reload()}
                notes={notes.notes}
                toursByDate={tours.toursByDate}
                monthStats={monthStats}
                onPrev={nav.goToPreviousMonth}
                onNext={nav.goToNextMonth}
                onOpenDay={setDayModal}
                onSelectTour={setOpenTourId}
                onPressStart={longPress.start}
                onPressEnd={longPress.clear}
                onShowBubble={bubble.show}
                onHideBubble={bubble.hide}
              />
            </section>

            <MonthNotesSection
              month={month}
              notes={notes.monthNotes}
              onSelect={setNoteDay}
            />
          </div>
        </div>

        <NoteBubble {...bubble.bubble} />

        {/* Modal del día (solo móvil, a pantalla completa) */}
        {dayModal && (
          <DayEventsModal
            dateISO={dayModal}
            availability={availability.availability[dayModal]}
            tours={dayModalTours}
            note={notes.notes[dayModal]}
            isPast={dayModal < today}
            onClose={() => setDayModal(null)}
            onSelectTour={(tourId) => {
              // Se cierra el modal del día para que no quede una capa invisible
              // encima del perfil al volver del tour.
              setDayModal(null);
              setOpenTourId(tourId);
            }}
            onEditNote={() => setNoteDay(dayModal)}
          />
        )}

        {notePickerOpen && (
          <NoteDayPickerModal
            guideId={guideId}
            initialYear={year}
            initialMonth={month}
            onClose={() => setNotePickerOpen(false)}
            onPick={(date, existingText) => {
              setNotePickerOpen(false);
              if (existingText) {
                notes.setNotes((current) => ({ ...current, [date]: existingText }));
              }
              setNoteDay(date);
            }}
          />
        )}

        {noteDay && (
          <DayNoteModal
            dateISO={noteDay}
            initialText={notes.notes[noteDay] ?? ""}
            onSave={(text) => void saveNote(noteDay, text)}
            onDelete={() => void saveNote(noteDay, "")}
            onClose={() => setNoteDay(null)}
          />
        )}

        {pickerMode && (
          <AvailabilityPickerModal
            guideId={guideId}
            mode={pickerMode}
            onClose={() => setPickerMode(null)}
            onSaved={() => void availability.reload()}
          />
        )}
      </div>

      {/* Tour abierto (EventPage) */}
      {openTourId && (
        <div className="flex min-h-0 flex-1 flex-col">
          <TourEventView
            tourId={openTourId}
            onClose={() => {
              setOpenTourId(null);
              // El tour pudo cambiar (cancelado, guía quitado...): se recargan
              // las tarjetas del calendario.
              void tours.reload();
            }}
          />
        </div>
      )}
    </div>
  );
}
