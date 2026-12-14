import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import {
  type CalendarEvent,
  type GuideRef,
  type GuideSlot,
  type SlotAssignment,
} from "../../../../shared/domain/tours";
import { useAuth } from "../../../auth";
import { useAttachmentRequirements } from "../../../../shared/hooks/useAttachmentRequirements";
import type { RadioDraft, TourFormState } from "../types";
import { useTourBillingPreview } from "../useTourBillingPreview";
import { guidesForSlot } from "./guideOptions";
import GuidesSection from "./GuidesSection";
import { resolveLanguage } from "./helpers";
import PhotoReview from "./PhotoReview";
import TourCommentsBlock from "./TourCommentsBlock";
import TourInfoSection from "./TourInfoSection";
import type { AssignGuideFn, SetForm, UnassignGuideFn } from "./types";
import { useCurrentGuideId } from "./useCurrentGuideId";
import { useGuideAvailability } from "./useGuideAvailability";
import { useInviteSent } from "./useInviteSent";
import { useReferenceData } from "./useReferenceData";
import { useTourFiles } from "./useTourFiles";

interface EventBodyProps {
  event: CalendarEvent;
  form: TourFormState;
  setForm: SetForm;
  editing: boolean;
  onAssignGuide: AssignGuideFn;
  onUnassignGuide: UnassignGuideFn;
  radios: RadioDraft[];
  onRadiosChange: (next: RadioDraft[]) => void;
}

// Cuerpo de la ficha del tour: solo compone. Los datos viven en los hooks
// `use*` de esta carpeta; cada bloque visual, en su propio archivo.
export default function EventBody({
  event,
  form,
  setForm,
  editing,
  onAssignGuide,
  onUnassignGuide,
  radios,
  onRadiosChange,
}: EventBodyProps) {
  const { t } = useTranslation("eventBody");
  const { isAdmin } = useAuth();
  const meta = event.meta ?? {};

  const currentGuideId = useCurrentGuideId();
  const ref = useReferenceData(isAdmin);
  const availability = useGuideAvailability(event, isAdmin);
  const { attachments, tourGuides, isFinalized } = useTourFiles(
    event.id,
    meta.status,
    isAdmin,
  );

  // Qué archivos exige este tour según su operador / proveedor (foto de grupo,
  // voucher, ambos o ninguno). null mientras se calcula.
  const { requirements } = useAttachmentRequirements(
    event.id,
    meta.operatorId ?? null,
    meta.providerId ?? null,
  );

  const language = resolveLanguage(form, meta, ref.providers);

  // Solo la coordinadora edita, y nunca un tour finalizado.
  const canEdit = editing && isAdmin && !isFinalized;
  const canManageGuides = isAdmin && !isFinalized;

  // ── Guías y confirmaciones ──────────────────────────────────────────────
  // Estado de confirmación de cada puesto (viene de fetchTours → adaptTours).
  const assignments: Partial<Record<GuideSlot, SlotAssignment>> =
    meta.assignments ?? {};

  const slotGuides: Record<GuideSlot, GuideRef | null> = {
    guide_lead_id: meta.guideLead ?? null,
    backup_1_id: meta.backup1 ?? null,
    backup_2_id: meta.backup2 ?? null,
    backup_3_id: meta.backup3 ?? null,
  };

  // Cambia si se asigna otro guía o si una asignación cambia de estado.
  const assignmentsKey = Object.values(assignments)
    .filter((a): a is SlotAssignment => !!a)
    .map((a) => `${a.id}:${a.status}`)
    .sort()
    .join(",");
  const { inviteSentAt, markSent } = useInviteSent(
    event.id,
    isAdmin,
    assignmentsKey,
  );

  const attachmentsKey = `${slotGuides.guide_lead_id?.id ?? null}-${slotGuides.backup_1_id?.id ?? null}-${slotGuides.backup_2_id?.id ?? null}-${slotGuides.backup_3_id?.id ?? null}-${String(meta.status ?? "")}`;

  const isAssignedGuide =
    currentGuideId !== null &&
    Object.values(slotGuides).some((g) => g?.id === currentGuideId);
  // Un tour cancelado no se factura: ni se calcula ni se queda "Calculando…".
  const isCancelled = String(meta.status ?? "").trim() === "Cancelado";

  // Facturación del día: la admin la ve en todas las filas de guía; un guía
  // asignado la calcula igual (la RLS solo le devuelve sus tours) y ve solo la
  // suya, en solo lectura.
  const billingPreview = useTourBillingPreview(
    event.id,
    event.date,
    (isAdmin || isAssignedGuide) && !isCancelled,
    attachmentsKey,
  );

  return (
    <div className="w-full min-w-0 bg-base-100">
      {/* ── Aviso de tour finalizado ── */}
      {isFinalized && (
        <div className="flex items-center gap-2 px-3 sm:px-5 py-2.5 bg-base-200 border-b border-base-content/10 text-xs font-semibold">
          <Lock size={13} className="opacity-60" />
          <span className="opacity-70">{t("finalizedNotice")}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-0 md:gap-3 lg:gap-4 p-0 lg:p-4">
        <TourInfoSection
          event={event}
          meta={meta}
          form={form}
          setForm={setForm}
          canEdit={canEdit}
          isAdmin={isAdmin}
          language={language}
          providers={ref.providers}
          operators={ref.operators}
          tourLeaders={ref.tourLeaders}
          leaderOperators={ref.leaderOperators}
          guides={ref.guides}
          radioStock={ref.radioStock}
          radios={radios}
          onRadiosChange={onRadiosChange}
        />

        <GuidesSection
          tourId={event.id}
          slotGuides={slotGuides}
          assignments={assignments}
          allGuides={ref.guides}
          guidesForSlot={(slot) =>
            guidesForSlot({
              slot,
              slotGuides,
              guides: ref.guides,
              availableIds: availability.availableGuideIds,
              leadElsewhere: availability.leadElsewhereIds,
              backupElsewhere: availability.backupElsewhereIds,
            })
          }
          loadingAvailability={availability.loading}
          tourLanguage={language.value}
          isAdmin={isAdmin}
          canManage={canManageGuides}
          currentGuideId={currentGuideId}
          isCancelled={isCancelled}
          billingPreview={billingPreview}
          inviteSentAt={inviteSentAt}
          onInviteSent={markSent}
          onAssignGuide={onAssignGuide}
          onUnassignGuide={onUnassignGuide}
          requirements={requirements}
          attachmentsKey={attachmentsKey}
        />
      </div>

      {/* ── Revisión de fotos: solo coordinadora y solo tour finalizado ── */}
      {isAdmin && isFinalized && attachments && requirements && (
        <div className="p-0 lg:px-4 lg:pb-4">
          <PhotoReview
            attachments={attachments}
            tourGuides={tourGuides}
            requires={requirements}
          />
        </div>
      )}

      {/* ── Comentario interno: lo ven la admin y los guías asignados ── */}
      {(isAdmin || isAssignedGuide) && (
        <div className="p-0 lg:px-4 lg:pb-4">
          <TourCommentsBlock
            key={event.id}
            tourId={event.id}
            isAdmin={isAdmin}
            guideId={currentGuideId}
            canWrite={isAssignedGuide}
          />
        </div>
      )}
    </div>
  );
}
