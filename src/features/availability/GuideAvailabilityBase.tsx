import { useState } from "react";
import { useTranslation } from "react-i18next";
import AvailabilityHeader from "./AvailabilityHeader";
import AvailabilityCalendar from "./AvailabilityCalendar";
import AvailabilityNotesAside from "./AvailabilityNotesAside";
import AvailabilityPickerModal from "./picker/AvailabilityPickerModal";
import { useGuideAvailability } from "./useGuideAvailability";
import type { PickerMode } from "./types";

export default function GuideAvailabilityBase() {
  const { t } = useTranslation("availability");
  const [pickerMode, setPickerMode] = useState<PickerMode | null>(null);
  const av = useGuideAvailability();

  if (av.loadingGuide) {
    return (
      <div className="flex items-center justify-center h-64">
        <span className="loading loading-spinner text-[var(--primary)]" />
      </div>
    );
  }

  if (!av.guideId) {
    return (
      <div className="p-4 max-w-lg mx-auto text-center py-16 opacity-60">
        <p className="text-sm">{t("page.noGuide")}</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl lg:max-w-5xl mx-auto px-0 sm:px-3 py-2 sm:py-4 flex flex-col gap-3 sm:gap-4 text-gray-800">
      <AvailabilityHeader stats={av.stats} onOpenPicker={setPickerMode} />

      {/* ── CALENDARIO + NOTAS (lado a lado desde lg, apilados antes) ── */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)] lg:items-start lg:justify-center">
        <AvailabilityCalendar
          viewYear={av.viewYear}
          viewMonth={av.viewMonth}
          availability={av.availability}
          notes={av.notes}
          loading={av.loading}
          onPrev={av.prevMonth}
          onNext={av.nextMonth}
        />
        <AvailabilityNotesAside noteList={av.noteList} />
      </div>

      {pickerMode && (
        <AvailabilityPickerModal
          guideId={av.guideId}
          mode={pickerMode}
          onClose={() => setPickerMode(null)}
          onSaved={av.loadMonth}
        />
      )}
    </div>
  );
}
