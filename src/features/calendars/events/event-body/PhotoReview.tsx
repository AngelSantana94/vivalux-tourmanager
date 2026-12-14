import { Camera } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  TourAttachmentsData,
  TourGuide,
} from "../../../../shared/domain/tours";
import type { AttachmentRequirements } from "../../../../shared/domain/tours/attachmentRequirements.adapter";
import { SECTION_CARD } from "./constants";
import PhotoGrid from "./PhotoGrid";

// ─── REVISIÓN DE FOTOS (SOLO ADMIN, SOLO TOUR FINALIZADO) ───────────────────
export default function PhotoReview({
  attachments,
  tourGuides,
  requires,
}: {
  attachments: TourAttachmentsData;
  tourGuides: TourGuide[];
  requires: AttachmentRequirements;
}) {
  const { t, i18n } = useTranslation("eventBody");

  // Se enseña lo que el tour exige y, además, lo que ya tenga archivos (por si
  // se subió antes de que cambiara la regla). Si no, no hay nada que revisar.
  const showPax =
    requires.pax ||
    Object.values(attachments.pax).some((urls) => urls.length > 0);
  const showVoucher =
    requires.voucher ||
    Object.values(attachments.voucher).some((urls) => urls.length > 0);

  if (!showPax && !showVoucher) return null;

  const rows: { id: string; name: string; role: string }[] = [
    ...tourGuides.map((g) => ({
      id: g.id,
      name: g.name,
      role: t(`roles.${g.slot}`),
    })),
    // Guías que subieron fotos pero ya no están asignados al tour.
    ...Object.keys({ ...attachments.pax, ...attachments.voucher })
      .filter((id) => !tourGuides.some((g) => g.id === id))
      .map((id) => ({ id, name: t("photoReview.formerGuide"), role: "" })),
  ];

  const completedLabel = attachments.completedAt
    ? new Date(attachments.completedAt).toLocaleString(i18n.language, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <section className={SECTION_CARD}>
      <div className="flex items-center gap-3 px-3 sm:px-5 py-4 border-b border-base-content/8">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-amber-50 text-amber-600">
          <Camera size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-xs font-extrabold uppercase tracking-[0.1em] block">
            {t("photoReview.title")}
          </span>
          <span className="text-[11px] opacity-40 block mt-0.5">
            {completedLabel
              ? t("photoReview.finishedOn", { date: completedLabel })
              : ""}
          </span>
        </div>
      </div>

      {rows.length === 0 && (
        <div className="px-3 sm:px-5 py-6 text-sm opacity-40">
          {t("photoReview.noGuidesNoPhotos")}
        </div>
      )}

      <div className="flex flex-col">
        {rows.map((row) => (
          <div
            key={row.id}
            className="px-3 sm:px-5 py-4 border-b border-base-content/8 last:border-none"
          >
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-bold">{row.name}</span>
              {row.role && (
                <span className="badge badge-ghost badge-sm">{row.role}</span>
              )}
            </div>

            <div
              className={`grid grid-cols-1 gap-4 ${
                showPax && showVoucher ? "md:grid-cols-2" : ""
              }`}
            >
              {showPax && (
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold opacity-40 uppercase tracking-[0.08em]">
                    {t("photoReview.paxPhoto")}
                  </span>
                  <PhotoGrid urls={attachments.pax[row.id] ?? []} />
                </div>
              )}
              {showVoucher && (
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold opacity-40 uppercase tracking-[0.08em]">
                    {t("photoReview.voucher")}
                  </span>
                  <PhotoGrid urls={attachments.voucher[row.id] ?? []} />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
