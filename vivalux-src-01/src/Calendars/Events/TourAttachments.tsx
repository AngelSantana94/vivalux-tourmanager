import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  FileText,
  ExternalLink,
  Loader2,
  CheckCircle2,
  X,
} from "lucide-react";
import {
  fetchTourAttachments,
  fetchTourGuides,
  fetchViewer,
  uploadTourAttachment,
  removeTourAttachment,
  completeTour,
  type AttachmentKind,
  type TourAttachmentsData,
  type TourGuide,
  type TourPhotos,
  type Viewer,
} from "./Services/TourAttachments.adapter";
import type { AttachmentRequirements } from "./AttachmentRequirements";

interface TourAttachmentsProps {
  tourId: string;
  // Qué archivos exige este tour (según operador / proveedor). Si no exige
  // ninguno solo se pinta el botón de finalizar.
  requires: AttachmentRequirements;
}

interface KindConfig {
  kind: AttachmentKind;
  label: string;
  itemLabel: string;
  icon: React.ReactNode;
  accept: string;
}

const KINDS: KindConfig[] = [
  {
    kind: "pax_photo",
    label: "Foto de grupo",
    itemLabel: "Foto",
    icon: <Camera size={15} />,
    accept: "image/*",
  },
  {
    kind: "voucher_photo",
    label: "Voucher",
    itemLabel: "Voucher",
    icon: <FileText size={15} />,
    accept: "image/*,application/pdf",
  },
];

const LABEL_BY_SLOT: Record<TourGuide["slot"], string> = {
  lead: "Guía Lead",
  backup1: "Back-up 1",
  backup2: "Back-up 2",
  backup3: "Back-up 3",
};

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function formatCompletedAt(iso: string): string {
  return new Date(iso).toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ─── FILA (un tipo de adjunto de un guía) ───────────────────────────────────
function PhotoRow({
  config,
  urls,
  canManage,
  onUpload,
  onRemove,
}: {
  config: KindConfig;
  urls: string[];
  canManage: boolean;
  onUpload: (file: File) => Promise<void>;
  onRemove: (url: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onUpload(file);
    } catch (err) {
      console.error(`Error subiendo ${config.label}:`, err);
      setError(errorMessage(err, "No se pudo subir. Inténtalo de nuevo."));
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleRemove(url: string) {
    setBusy(true);
    setError(null);
    try {
      await onRemove(url);
    } catch (err) {
      console.error(`Error quitando ${config.label}:`, err);
      setError(errorMessage(err, "No se pudo quitar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-start gap-3 px-5 py-3 border-b border-base-content/5 last:border-none">
      <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-cyan-100 text-cyan-600">
        {config.icon}
      </div>
      <span className="text-[11px] font-bold opacity-40 uppercase tracking-wide w-28 shrink-0 pt-2.5">
        {config.label}
      </span>

      <div className="flex-1 min-w-0 flex flex-col gap-1.5 pt-1.5">
        {urls.length === 0 ? (
          <span className="text-sm opacity-40">Sin subir</span>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {urls.map((url) => (
              <span key={url} className="flex items-center gap-1">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-cyan-700 hover:text-cyan-800 flex items-center gap-1"
                >
                  {config.itemLabel}
                  <ExternalLink size={13} />
                </a>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleRemove(url)}
                    disabled={busy}
                    title="Quitar"
                    className="opacity-30 hover:opacity-70 disabled:opacity-20"
                  >
                    <X size={13} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
        {error && <span className="text-xs text-error">{error}</span>}
      </div>

      {canManage && (
        <div className="relative mt-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            disabled={busy}
            className="btn btn-ghost btn-xs disabled:opacity-40"
          >
            {busy ? (
              <Loader2 size={14} className="animate-spin" />
            ) : urls.length > 0 ? (
              "Cambiar"
            ) : (
              "Subir"
            )}
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-base-content/10 bg-base-100 shadow-lg p-1 flex flex-col">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm justify-start gap-2"
                  onClick={() => {
                    setMenuOpen(false);
                    cameraRef.current?.click();
                  }}
                >
                  <Camera size={14} /> Hacer foto
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm justify-start gap-2"
                  onClick={() => {
                    setMenuOpen(false);
                    fileRef.current?.click();
                  }}
                >
                  <FileText size={14} /> Elegir archivo
                </button>
              </div>
            </>
          )}

          {/* Cámara directa (en escritorio abre el selector normal) */}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFile(e.target.files)}
          />
          {/* Galería / archivos (el voucher también admite PDF) */}
          <input
            ref={fileRef}
            type="file"
            accept={config.accept}
            className="hidden"
            onChange={(e) => handleFile(e.target.files)}
          />
        </div>
      )}
    </div>
  );
}

// ─── COMPONENTE PRINCIPAL ───────────────────────────────────────────────────
export default function TourAttachments({
  tourId,
  requires,
}: TourAttachmentsProps) {
  const [data, setData] = useState<TourAttachmentsData | null>(null);
  const [guides, setGuides] = useState<TourGuide[] | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [attachments, tourGuides, who] = await Promise.all([
        fetchTourAttachments(tourId),
        fetchTourGuides(tourId),
        fetchViewer(),
      ]);
      setData(attachments);
      setGuides(tourGuides);
      setViewer(who);
    } catch (err) {
      console.error("Error cargando adjuntos:", err);
      setLoadError(errorMessage(err, "No se pudieron cargar los adjuntos."));
    }
  }, [tourId]);

  useEffect(() => {
    load();
  }, [load]);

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

  function applyPhotos(photos: TourPhotos) {
    setData((prev) => (prev ? { ...prev, ...photos } : prev));
  }

  async function handleComplete() {
    setCompleting(true);
    setCompleteError(null);
    try {
      const iso = await completeTour(tourId);
      setData((prev) => (prev ? { ...prev, completedAt: iso } : prev));
    } catch (err) {
      console.error("Error finalizando el tour:", err);
      setCompleteError(errorMessage(err, "No se pudo finalizar el tour."));
    } finally {
      setCompleting(false);
    }
  }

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
