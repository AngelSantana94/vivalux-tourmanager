import { useState } from "react";
import { ChevronDown, ChevronUp, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  adminConfirmAssignment,
  respondToAssignment,
  type GuideSlot,
  type SlotAssignment,
  type GuideRef,
} from "../../../../shared/domain/tours";
import type { AttachmentRequirements } from "../../../../shared/domain/tours/attachmentRequirements.adapter";
import { sendGuideInvite } from "../../services/guideInvite.adapter";
import GuideBillingPanel from "../GuideBillingPanel";
import type { TourBillingPreview } from "../useTourBillingPreview";
import TourAttachments from "../TourAttachments";
import { SECTION_CARD, SLOTS } from "./constants";
import GuideSlotRow from "./GuideSlotRow";
import type { AssignGuideFn, GuideFull, UnassignGuideFn } from "./types";

type SlotGuides = Record<GuideSlot, GuideRef | null>;

// Columna derecha: guías asignados (titular + back-ups, con su facturación) y
// multimedia / finalizar.
export default function GuidesSection({
  tourId,
  slotGuides,
  assignments,
  allGuides,
  guidesForSlot,
  loadingAvailability,
  tourLanguage,
  isAdmin,
  canManage,
  currentGuideId,
  isCancelled,
  billingPreview,
  inviteSentAt,
  onInviteSent,
  onAssignGuide,
  onUnassignGuide,
  requirements,
  attachmentsKey,
}: {
  tourId: string;
  slotGuides: SlotGuides;
  assignments: Partial<Record<GuideSlot, SlotAssignment>>;
  allGuides: { id: string; name: string }[];
  guidesForSlot: (slot: GuideSlot) => GuideFull[];
  loadingAvailability: boolean;
  tourLanguage: string | null;
  isAdmin: boolean;
  canManage: boolean;
  currentGuideId: string | null;
  isCancelled: boolean;
  billingPreview: TourBillingPreview;
  inviteSentAt: Record<string, string>;
  onInviteSent: (assignmentId: string) => void;
  onAssignGuide: AssignGuideFn;
  onUnassignGuide: UnassignGuideFn;
  requirements: AttachmentRequirements | null;
  attachmentsKey: string;
}) {
  const { t } = useTranslation("eventBody");
  const [expanded, setExpanded] = useState(true);

  const needsFiles =
    !!requirements && (requirements.pax || requirements.voucher);

  // Solo el primer puesto libre enseña "+ Añadir …": titular y después
  // back-up 1, 2 y 3, de uno en uno.
  const firstFree = SLOTS.findIndex(({ slot }) => !slotGuides[slot]);

  return (
    <section className={`${SECTION_CARD} flex flex-col`}>
      {/* ── Guías asignados (colapsable) ── */}
      <div>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="w-full flex items-center gap-3 px-3 sm:px-5 py-4 border-b border-base-content/8 hover:bg-base-content/[0.025] active:bg-base-content/[0.05] transition-colors"
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-indigo-50 text-indigo-600">
            <Users size={16} />
          </div>
          <div className="flex-1 text-left">
            <span className="text-xs font-extrabold uppercase tracking-[0.1em] block">
              {t("guides.title")}
            </span>
            <span className="text-[11px] opacity-40 block mt-0.5">
              {t("guides.subtitle")}
            </span>
          </div>
          {expanded ? (
            <ChevronUp size={17} className="opacity-45" />
          ) : (
            <ChevronDown size={17} className="opacity-45" />
          )}
        </button>

        {expanded && (
          <div className="flex flex-col gap-3 p-3 sm:p-4">
            {/* Sin ningún guía y sin poder asignar (guía normal): solo texto. */}
            {!canManage && SLOTS.every(({ slot }) => !slotGuides[slot]) && (
              <span className="text-sm font-medium opacity-40">
                {t("unassigned")}
              </span>
            )}

            {SLOTS.map(({ slot, labelKey }, idx) => {
              const assignment = assignments[slot];
              const current = slotGuides[slot];
              const addLabel =
                slot === "guide_lead_id"
                  ? t("guides.addLead", { defaultValue: "Añadir guía titular" })
                  : t("guides.addBackup", {
                      n: idx,
                      defaultValue: `Añadir back-up ${idx}`,
                    });

              return (
                <GuideSlotRow
                  key={slot}
                  label={t(`slotLabels.${labelKey}`)}
                  addLabel={addLabel}
                  showAdd={idx === firstFree}
                  tourLanguage={tourLanguage}
                  current={current}
                  guides={guidesForSlot(slot)}
                  loading={loadingAvailability}
                  assignment={assignment}
                  isMine={
                    !!assignment &&
                    currentGuideId !== null &&
                    assignment.guideId === currentGuideId
                  }
                  rejectedName={
                    assignment?.status === "rejected"
                      ? (allGuides.find((g) => g.id === assignment.guideId)
                          ?.name ?? null)
                      : null
                  }
                  onAssign={(guideId) => onAssignGuide(tourId, guideId, slot)}
                  onUnassign={() => onUnassignGuide(tourId, slot)}
                  canAdminConfirm={isAdmin}
                  canManage={canManage}
                  onRespond={respondToAssignment}
                  onAdminConfirm={adminConfirmAssignment}
                  onSendInvite={async (id) => {
                    await sendGuideInvite(id);
                    onInviteSent(id);
                  }}
                  inviteSent={!!assignment && !!inviteSentAt[assignment.id]}
                  billingPanel={
                    // Admin: todas las filas. Guía: solo la suya, sin
                    // selectores (readOnly).
                    current && (isAdmin || current.id === currentGuideId) ? (
                      <GuideBillingPanel
                        guideId={current.id}
                        tourId={tourId}
                        preview={billingPreview}
                        cancelled={isCancelled}
                        readOnly={!isAdmin}
                      />
                    ) : null
                  }
                />
              );
            })}
          </div>
        )}

        {/* Tours que no piden foto ni voucher (p. ej. Visolume): solo el botón
            de finalizar, justo debajo del back-up 3. */}
        {requirements && !needsFiles && (
          <TourAttachments
            key={attachmentsKey}
            tourId={tourId}
            requires={requirements}
          />
        )}
      </div>

      {/* ── Multimedia y finalizar (solo si el tour pide algún archivo) ── */}
      {requirements && needsFiles && (
        <div className="border-t border-base-content/10 mt-1">
          <TourAttachments
            key={attachmentsKey}
            tourId={tourId}
            requires={requirements}
          />
        </div>
      )}
    </section>
  );
}
