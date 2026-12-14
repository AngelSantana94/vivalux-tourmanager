import { CheckCircle2, Loader2 } from "lucide-react";
import {
  removeTourAttachment,
  uploadTourAttachment,
} from "../../../shared/domain/tours";
import type { AttachmentRequirements } from "../../../shared/domain/tours/attachmentRequirements.adapter";
import { KINDS, LABEL_BY_SLOT, formatCompletedAt } from "./attachmentsConfig";
import PhotoRow from "./PhotoRow";
import { useTourAttachments } from "./useTourAttachments";

interface TourAttachmentsProps {
  tourId: string;
  // Qué archivos exige este tour (según operador / proveedor). Si no exige
  // ninguno solo se pinta el botón de finalizar.
  requires: AttachmentRequirements;
}

export default function TourAttachments({
  tourId,
  requires,
}: TourAttachmentsProps) {
  const {
    data,
    guides,
    viewer,
    loadError,
    load,
    applyPhotos,
    completing,
    completeError,
    handleComplete,
  } = useTourAttachments(tourId);

  if (loadError) {
    return (
      <div className="border-t-8 border-base-200/40 px-5 py-4 flex items-center gap-3">
        <span className="text-sm text-error">{loadError}</span>
        <button type="button" onClick={load} className="btn btn-ghost btn-xs">
          Reintentar
        </button>
      </div>
    );
  }

  if (!data || !guides || !viewer) {
    return (
      <div className="border-t-8 border-base-200/40 px-5 py-4">
        <Loader2 size={16} className="animate-spin opacity-40" />
      </div>
    );
  }

  // Una sección por guía asignado (si la misma persona ocupa dos puestos,
  // solo aparece una vez, con el primer puesto).
  const sections: { label: string; guide: { id: string; name: string } }[] = [];
  for (const g of guides) {
    if (!sections.some((s) => s.guide.id === g.id)) {
      sections.push({
        label: LABEL_BY_SLOT[g.slot],
        guide: { id: g.id, name: g.name },
      });
    }
  }

  // Sin guías asignados no hay nada que subir todavía.
  if (sections.length === 0) return null;

  const leadId = guides.find((g) => g.slot === "lead")?.id ?? null;
  const isCompleted = !!data.completedAt;

  // Todos ven todas las secciones; solo el dueño (o la coordinadora) edita.
  const canManage = (guideId: string) =>
    !isCompleted && (viewer.isAdmin || viewer.guideId === guideId);
  const isOwnSection = (guideId: string) => viewer.guideId === guideId;

  // El guía lead o la coordinadora son quienes cierran el tour.
  const canFinish =
    !isCompleted &&
    (viewer.isAdmin || (leadId !== null && viewer.guideId === leadId));
  // Solo cuentan los archivos que este tour exige.
  const needsFiles = requires.pax || requires.voucher;
  const allUploaded = sections.every(
    (s) =>
      (!requires.pax || (data.pax[s.guide.id]?.length ?? 0) > 0) &&
      (!requires.voucher || (data.voucher[s.guide.id]?.length ?? 0) > 0),
  );
  const missingHint =
    requires.pax && requires.voucher
      ? "Todos los guías deben subir foto de grupo y voucher"
      : requires.voucher
        ? "Todos los guías deben subir el voucher"
        : "Todos los guías deben subir la foto de grupo";

  // Filas que se enseñan: las exigidas, más las que ya tengan algo subido (por
  // si el tour se subió antes de que cambiara la regla).
  const visibleKinds = KINDS.filter((config) => {
    const byGuide = config.kind === "pax_photo" ? data.pax : data.voucher;
    const required =
      config.kind === "pax_photo" ? requires.pax : requires.voucher;
    return required || Object.values(byGuide).some((urls) => urls.length > 0);
  });

  return (
    <div
      className={
        needsFiles
          ? "border-t-8 border-base-200/40"
          : "border-t border-base-content/10"
      }
    >
      {visibleKinds.length > 0 &&
        sections.map(({ label, guide }) => (
          <div key={guide.id} className="border-b border-base-content/10">
            <div className="px-5 pt-3 pb-1 flex items-center gap-2 text-xs font-black uppercase tracking-wide opacity-60">
              <span>
                {label}: {guide.name}
              </span>
              {isOwnSection(guide.id) && (
                <span className="badge badge-xs badge-outline normal-case font-semibold">
                  Tú
                </span>
              )}
            </div>
            {visibleKinds.map((config) => {
              const byGuide =
                config.kind === "pax_photo" ? data.pax : data.voucher;
              return (
                <PhotoRow
                  key={config.kind}
                  config={config}
                  urls={byGuide[guide.id] ?? []}
                  canManage={canManage(guide.id)}
                  onUpload={async (file) =>
                    applyPhotos(
                      await uploadTourAttachment(
                        tourId,
                        config.kind,
                        file,
                        guide.id,
                      ),
                    )
                  }
                  onRemove={async (url) =>
                    applyPhotos(
                      await removeTourAttachment(
                        tourId,
                        config.kind,
                        url,
                        guide.id,
                      ),
                    )
                  }
                />
              );
            })}
          </div>
        ))}

      <div className="flex items-center gap-3 px-5 py-3.5">
        {isCompleted ? (
          <div className="flex items-center gap-2 text-emerald-600 text-sm font-semibold">
            <CheckCircle2 size={16} />
            Tour completado · {formatCompletedAt(data.completedAt!)}
          </div>
        ) : canFinish ? (
          <>
            <button
              type="button"
              onClick={handleComplete}
              disabled={!allUploaded || completing}
              title={allUploaded ? undefined : missingHint}
              className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white border-none disabled:bg-base-300 disabled:text-base-content/40"
            >
              {completing ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                "Finalizar tour"
              )}
            </button>
            {completeError && (
              <span className="text-xs text-error">{completeError}</span>
            )}
          </>
        ) : (
          <span className="text-xs opacity-40">
            {needsFiles
              ? "El guía lead o la coordinadora finalizan el tour cuando todos hayan subido sus archivos."
              : "El guía lead o la coordinadora finalizan el tour."}
          </span>
        )}
      </div>
    </div>
  );
}
