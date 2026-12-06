import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Pencil,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import {
  addPhotoLeaders,
  confirmPhotoTours,
  previewPhotoTours,
  readToursFromImage,
  type PhotoConfirmResult,
  type PhotoField,
  type PhotoNewLeader,
  type PhotoPreview,
  type PhotoPreviewRow,
  type PhotoReadResult,
  type PhotoRejectedRow,
  type PhotoTour,
} from "../Calendars/Services/Supabase.adapter";

interface AddTourPhotoModalProps {
  onClose: () => void;
}

type Step =
  | "pick"
  | "ready"
  | "reading"
  | "checking"
  | "preview"
  | "saving"
  | "done"
  | "error";

// Cada tour leído: `cur` es lo que se envía a la edge (con las ediciones de la
// admin) y `orig` lo que leyó la IA, para poder marcar "Editado" y restaurar.
type Item = { cur: PhotoTour; orig: PhotoTour };

const TOUR_FIELDS: (keyof PhotoTour)[] = [
  "tour_type",
  "service_id",
  "guide",
  "phone",
  "date",
];
const isEdited = (it: Item) =>
  TOUR_FIELDS.some((f) => (it.cur[f] ?? null) !== (it.orig[f] ?? null));

const FIELD_LABELS: Record<PhotoField, string> = {
  tour_type: "Tipo de tour",
  service_id: "ID",
  guide: "Tour leader",
  phone: "Teléfono",
  date: "Fecha",
};

const ACTION_BADGE = {
  insert: ["badge-success", "Nuevo"],
  fill: ["badge-info", "Completa datos"],
  unchanged: ["badge-ghost", "Ya existe"],
} as const;

// Márgenes laterales mínimos en móvil.
const PX = "px-1.5 sm:px-5";

const typeKey = (s: string) => s.trim().toLowerCase();

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const s = d.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const errText = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;

// ─── FILA DE LA VISTA PREVIA ────────────────────────────────────────────────
function PhotoRow({
  row,
  edited,
  newLeader,
  newType,
  onEdit,
}: {
  row: PhotoPreviewRow;
  edited: boolean;
  newLeader: boolean;
  newType: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];
  const detail = [row.note, ...row.warnings].filter(Boolean).join(" · ");

  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 last:border-none ${
        row.action === "unchanged" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span
          className={`text-sm font-bold ${!row.tour_type ? "text-warning" : ""}`}
        >
          {row.tour_type ?? "Sin tipo"}
        </span>
        {row.operatorName ? (
          <span className="text-xs opacity-60">
            · {row.operatorName}
            {row.operatorSource === "type" ? " (por tipo)" : ""}
          </span>
        ) : (
          <span className="text-xs text-warning">· Sin operador</span>
        )}
        {newType && (
          <span className="badge badge-xs border-emerald-300 bg-emerald-50 text-emerald-700">
            Tipo nuevo
          </span>
        )}
        {edited && (
          <span className="badge badge-primary badge-outline badge-xs">
            Editado
          </span>
        )}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <span className={`badge badge-sm ${badgeCls}`}>{badgeText}</span>
          <button
            type="button"
            onClick={onEdit}
            className="btn btn-ghost btn-xs gap-1"
            aria-label={`Editar ${row.tour_type ?? "tour"}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>
          {row.leaderName ? `TL: ${row.leaderName}` : "TL sin indicar"}
          {newLeader && (
            <span className="badge badge-xs ml-1 border-emerald-300 bg-emerald-50 text-emerald-700">
              Guía nuevo
            </span>
          )}
        </span>
        <span>{row.phone ?? "sin teléfono"}</span>
        <span className="font-mono opacity-70">
          {row.service_id}
          {row.generated ? " (generado)" : ""}
        </span>
      </div>

      {detail && <p className="mt-1 text-xs text-warning">{detail}</p>}
    </div>
  );
}

function RejectedRow({
  row,
  onEdit,
}: {
  row: PhotoRejectedRow;
  onEdit: () => void;
}) {
  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 bg-error/5`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold text-error">
          {row.tour_type ?? "—"}
        </span>
        <span className="badge badge-error badge-sm ml-auto">Rechazado</span>
        <button
          type="button"
          onClick={onEdit}
          className="btn btn-ghost btn-xs gap-1"
        >
          <Pencil size={12} /> Editar
        </button>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>{row.guide ? `TL: ${row.guide}` : "TL sin indicar"}</span>
        <span>{row.phone ?? "sin teléfono"}</span>
        <span className="font-mono">{row.service_id ?? "sin ID"}</span>
        <span>{row.date ?? "sin fecha"}</span>
      </div>
      <p className="mt-1 text-xs text-error">{row.reason}</p>
    </div>
  );
}

// ─── MODAL DE EDICIÓN DE UN TOUR ────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado.
function EditPhotoModal({
  item,
  edited,
  onSave,
  onRestore,
  onRemove,
  onClose,
}: {
  item: Item;
  edited: boolean;
  onSave: (t: PhotoTour) => void;
  onRestore: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const c = item.cur;
  const [f, setF] = useState({
    tour_type: c.tour_type ?? "",
    service_id: c.service_id ?? "",
    guide: c.guide ?? "",
    phone: c.phone ?? "",
    date: c.date && /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : "",
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (k: keyof typeof f) => (v: string) =>
    setF((p) => ({ ...p, [k]: v }));
  const nn = (s: string) => (s.trim() === "" ? null : s.trim());

  const input =
    "input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300";
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ph-edit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-neutral-900 w-full h-dvh sm:h-auto sm:max-h-[90vh] sm:max-w-md flex flex-col overflow-hidden rounded-none sm:rounded-3xl sm:shadow-2xl">
        <div
          className={`flex items-center gap-3 ${PX} py-3 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3`}
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <Pencil size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="ph-edit-title" className="text-base font-bold">
              Editar tour
            </h2>
            <p className="text-[11px] text-neutral-500 font-mono truncate">
              {item.orig.service_id ?? "sin ID"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn btn-ghost btn-sm btn-square"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        <div className={`flex-1 overflow-y-auto ${PX} py-4`}>
          <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:gap-x-3">
            <div className="col-span-2">
              <label htmlFor="p-type" className={label}>
                Tipo de tour
              </label>
              <input
                id="p-type"
                value={f.tour_type}
                onChange={(e) => set("tour_type")(e.target.value)}
                className={input}
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="p-id" className={label}>
                ID
              </label>
              <input
                id="p-id"
                value={f.service_id}
                onChange={(e) => set("service_id")(e.target.value)}
                className={`${input} font-mono`}
                placeholder="Vacío: se genera uno"
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="p-guide" className={label}>
                Tour leader
              </label>
              <input
                id="p-guide"
                value={f.guide}
                onChange={(e) => set("guide")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="p-phone" className={label}>
                Teléfono
              </label>
              <input
                id="p-phone"
                inputMode="tel"
                value={f.phone}
                onChange={(e) => set("phone")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="p-date" className={label}>
                Fecha
              </label>
              <input
                id="p-date"
                type="date"
                value={f.date}
                onChange={(e) => set("date")(e.target.value)}
                className={input}
              />
            </div>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 ${PX} py-3 border-t border-neutral-100 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]`}
        >
          <button
            type="button"
            onClick={onRemove}
            className="btn btn-ghost btn-sm gap-1 text-error"
          >
            <Trash2 size={14} /> Quitar
          </button>
          {edited && (
            <button
              type="button"
              onClick={onRestore}
              className="btn btn-ghost btn-sm gap-1"
            >
              <RotateCcw size={14} /> Restaurar
            </button>
          )}
          <button onClick={onClose} className="btn btn-ghost btn-sm ml-auto">
            Cancelar
          </button>
          <button
            onClick={() =>
              onSave({
                tour_type: nn(f.tour_type),
                service_id: nn(f.service_id),
                guide: nn(f.guide),
                phone: nn(f.phone),
                date: nn(f.date),
              })
            }
            className="btn btn-primary btn-sm"
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────
export default function AddTourPhotoModal({ onClose }: AddTourPhotoModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reqRef = useRef(0); // descarta respuestas de vistas previas antiguas

  const [step, setStep] = useState<Step>("pick");
  const [image, setImage] = useState<string | null>(null);
  const [read, setRead] = useState<PhotoReadResult | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [preview, setPreview] = useState<PhotoPreview | null>(null);
  const [confirmResult, setConfirmResult] = useState<PhotoConfirmResult | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [acceptedTypes, setAcceptedTypes] = useState<string[]>([]);

  const busy = step === "reading" || step === "checking" || step === "saving";

  function handleImage(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result as string);
      setRead(null);
      setItems([]);
      setPreview(null);
      setErrorMsg(null);
      setAcceptedTypes([]);
      setStep("ready");
    };
    reader.readAsDataURL(file);
  }

  function reset() {
    reqRef.current++;
    setImage(null);
    setRead(null);
    setItems([]);
    setPreview(null);
    setErrorMsg(null);
    setAcceptedTypes([]);
    setEditingIndex(null);
    setRefreshing(false);
    setStep("pick");
  }

  // Vuelve a pedir la vista previa con los tours ya editados: la edge
  // recalcula IDs, estados y avisos, así que no hay que duplicar su lógica.
  async function refresh(next: Item[]) {
    const id = ++reqRef.current;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const p = await previewPhotoTours(next.map((i) => i.cur));
      if (id === reqRef.current) setPreview(p);
    } catch (err) {
      if (id === reqRef.current) {
        setErrorMsg(errText(err, "Error actualizando la vista previa."));
      }
    } finally {
      if (id === reqRef.current) setRefreshing(false);
    }
  }

  async function handleContinue() {
    if (!image) return;
    setErrorMsg(null);
    try {
      setStep("reading");
      const r = await readToursFromImage(image);
      setRead(r);
      const list = r.tours.map((t) => ({ cur: t, orig: t }));
      setItems(list);

      setStep("checking");
      setPreview(await previewPhotoTours(r.tours));
      setStep("preview");
    } catch (err) {
      setErrorMsg(errText(err, "Error leyendo la imagen."));
      setStep("error");
    }
  }

  async function handleConfirm() {
    if (!read) return;
    setStep("saving");
    setErrorMsg(null);
    try {
      setConfirmResult(await confirmPhotoTours(items.map((i) => i.cur)));
      setStep("done");
      // No hace falta refrescar el calendario a mano: la suscripción Realtime
      // de useSupabaseEvents recoge los tours nuevos sola.
    } catch (err) {
      setErrorMsg(errText(err, "Error guardando los tours."));
      setStep("error");
    }
  }

  // ── Ediciones ──
  function updateItems(next: Item[]) {
    setItems(next);
    setEditingIndex(null);
    void refresh(next);
  }
  const saveEdit = (i: number, cur: PhotoTour) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur } : it)));
  const restoreEdit = (i: number) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur: it.orig } : it)));
  const removeRow = (i: number) => updateItems(items.filter((_, k) => k !== i));

  // "Usar «Kali»": cambia el guía de todas las filas afectadas.
  function useSimilar(leader: PhotoNewLeader, name: string) {
    const rows = new Set(leader.rows);
    updateItems(
      items.map((it, k) =>
        rows.has(k) ? { ...it, cur: { ...it.cur, guide: name } } : it,
      ),
    );
  }

  async function addLeaders(list: PhotoNewLeader[]) {
    setAdding(true);
    setErrorMsg(null);
    try {
      await addPhotoLeaders(
        list.map((l) => ({ name: l.name, phone: l.phone })),
      );
      await refresh(items);
    } catch (err) {
      setErrorMsg(errText(err, "No pude añadir el tour leader."));
    } finally {
      setAdding(false);
    }
  }

  // ── Derivados ──
  const pendingLeaders = preview?.newLeaders ?? [];
  const pendingTypes = (preview?.newTourTypes ?? []).filter(
    (t) => !acceptedTypes.includes(typeKey(t.name)),
  );
  const newLeaderRows = useMemo(
    () => new Set(pendingLeaders.flatMap((l) => l.rows)),
    [pendingLeaders],
  );
  const newTypeRows = useMemo(
    () => new Set(pendingTypes.flatMap((t) => t.rows)),
    [pendingTypes],
  );

  const groups = useMemo(() => {
    const map = new Map<string, PhotoPreviewRow[]>();
    for (const r of preview?.rows ?? []) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [preview]);

  const count = preview?.rows.length ?? 0;
  const editedCount = items.filter(isEdited).length;
  const inPreview = step === "preview" || step === "saving";
  const canConfirm =
    inPreview &&
    count > 0 &&
    !refreshing &&
    !adding &&
    pendingLeaders.length === 0;

  const title =
    step === "done"
      ? "Tours guardados"
      : inPreview && preview
        ? `Se han leído ${count} tour${count !== 1 ? "s" : ""}`
        : "Añadir tour desde foto";

  const showImage =
    image &&
    (step === "ready" ||
      step === "reading" ||
      step === "checking" ||
      step === "error");

  const editingItem = editingIndex !== null ? items[editingIndex] : undefined;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) onClose();
        }}
      >
        {/* Móvil: pantalla completa y sin márgenes. Portátil: modal centrado. */}
        <div
          className={[
            "bg-white text-neutral-900 w-full h-dvh sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden rounded-none sm:rounded-3xl sm:shadow-2xl",
            inPreview ? "sm:max-w-3xl" : "sm:max-w-xl",
          ].join(" ")}
        >
          {/* Cabecera */}
          <div
            className={`flex items-center gap-3 ${PX} py-3 sm:py-4 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4`}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
              <Camera size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold leading-tight">{title}</h2>
              {step === "pick" && (
                <p className="text-xs text-neutral-500 mt-0.5">
                  Haz una captura o sube una imagen del documento.
                </p>
              )}
            </div>
            {refreshing && (
              <Loader2 size={15} className="animate-spin text-neutral-400" />
            )}
            <button
              onClick={onClose}
              disabled={busy}
              className="btn btn-ghost btn-sm btn-square disabled:opacity-40"
              aria-label="Cerrar"
            >
              <X size={18} />
            </button>
          </div>

          {/* Contenido */}
          <div className="flex-1 overflow-y-auto">
            {errorMsg && step !== "error" && (
              <div
                className={`flex items-center gap-2 text-sm text-error bg-error/10 ${PX} py-2.5`}
              >
                <AlertTriangle size={15} className="shrink-0" />
                <span className="break-words">{errorMsg}</span>
              </div>
            )}

            {/* Elegir imagen */}
            {step === "pick" && (
              <div className={`${PX} py-3 sm:py-5`}>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="w-full min-h-64 border-2 border-dashed border-neutral-200 rounded-3xl flex flex-col items-center justify-center gap-3 hover:border-primary/50 hover:bg-neutral-50 transition-colors"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center">
                    <Camera size={22} className="text-neutral-500" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold">Seleccionar captura</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      PNG, JPG o WEBP
                    </p>
                  </div>
                  <span className="btn btn-sm btn-outline gap-2">
                    <ImagePlus size={15} />
                    Elegir imagen
                  </span>
                </button>
              </div>
            )}

            {/* Imagen elegida / leyendo */}
            {showImage && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <div className="rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-50">
                  <img
                    src={image!}
                    alt="Documento seleccionado"
                    className="w-full max-h-[50vh] object-contain"
                  />
                </div>
                <div className="flex items-center gap-2 rounded-2xl bg-primary/10 text-primary px-3 py-3 text-xs">
                  {busy ? (
                    <Loader2 size={16} className="shrink-0 animate-spin" />
                  ) : (
                    <Sparkles size={16} className="shrink-0" />
                  )}
                  <span>
                    {step === "reading"
                      ? "Leyendo la imagen..."
                      : step === "checking"
                        ? "Comprobando los tours..."
                        : "La IA detecta las columnas por su contenido, aunque cambie el orden."}
                  </span>
                </div>
              </div>
            )}

            {/* Error */}
            {step === "error" && errorMsg && (
              <div className={`${PX} py-3`}>
                <div className="flex items-center gap-2 text-sm text-error bg-error/10 rounded-2xl px-3 py-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span className="break-words">{errorMsg}</span>
                </div>
              </div>
            )}

            {/* Vista previa */}
            {inPreview && preview && read && (
              <div className="flex flex-col">
                <div
                  className={`${PX} py-3 border-b border-neutral-100 flex flex-col gap-2`}
                >
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["Nuevos", preview.summary.toInsert, "badge-success"],
                        ["A completar", preview.summary.toFill, "badge-info"],
                        [
                          "Ya existen",
                          preview.summary.unchanged,
                          "badge-ghost",
                        ],
                        ["Rechazados", preview.summary.rejected, "badge-error"],
                      ] as [string, number, string][]
                    )
                      .filter(([, n]) => n > 0)
                      .map(([l, n, cls]) => (
                        <span key={l} className={`badge ${cls} gap-1`}>
                          <strong>{n}</strong> {l}
                        </span>
                      ))}
                  </div>
                  {editedCount > 0 && (
                    <p className="text-xs text-primary">
                      {editedCount} tour{editedCount === 1 ? "" : "s"} editado
                      {editedCount === 1 ? "" : "s"} a mano.
                    </p>
                  )}

                  {/* Por añadir a la BD (verde) */}
                  {(pendingLeaders.length > 0 || pendingTypes.length > 0) && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-2.5 flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-emerald-800 flex-1">
                          Nuevo en la base de datos
                        </span>
                        {pendingLeaders.length > 1 && (
                          <button
                            type="button"
                            disabled={adding}
                            onClick={() => addLeaders(pendingLeaders)}
                            className="btn btn-primary btn-xs gap-1"
                          >
                            {adding && (
                              <Loader2 size={12} className="animate-spin" />
                            )}
                            Añadir todos los guías
                          </button>
                        )}
                      </div>

                      {pendingLeaders.map((l) => (
                        <div
                          key={`l-${l.name}`}
                          className="rounded-xl bg-white border border-emerald-100 px-2.5 py-2"
                        >
                          <div className="flex items-start gap-2">
                            <UserPlus
                              size={15}
                              className="text-emerald-600 mt-0.5 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold break-words">
                                {l.name}
                              </p>
                              <p className="text-xs text-neutral-500">
                                Tour leader nuevo
                                {l.phone ? ` · ${l.phone}` : ""} ·{" "}
                                {l.rows.length} tour
                                {l.rows.length !== 1 ? "s" : ""}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={adding}
                              onClick={() => addLeaders([l])}
                              className="btn btn-primary btn-xs shrink-0"
                            >
                              Añadir
                            </button>
                          </div>
                          {l.similar.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">
                              <span className="text-xs text-neutral-500">
                                ¿Es el mismo?
                              </span>
                              {l.similar.map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  disabled={adding}
                                  onClick={() => useSimilar(l, s)}
                                  className="btn btn-outline btn-xs"
                                >
                                  Usar «{s}»
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}

                      {pendingTypes.map((t) => (
                        <div
                          key={`t-${t.name}`}
                          className="rounded-xl bg-white border border-emerald-100 px-2.5 py-2 flex items-start gap-2"
                        >
                          <Tag
                            size={15}
                            className="text-emerald-600 mt-0.5 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold break-words">
                              {t.name}
                            </p>
                            <p className="text-xs text-neutral-500">
                              Tipo de tour nuevo · {t.rows.length} tour
                              {t.rows.length !== 1 ? "s" : ""}. Se crea con el
                              tour; si es un error de lectura, edítalo.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setAcceptedTypes((p) => [...p, typeKey(t.name)])
                            }
                            className="btn btn-primary btn-xs shrink-0"
                          >
                            Aceptar
                          </button>
                        </div>
                      ))}

                      {pendingLeaders.length > 0 && (
                        <p className="text-xs text-emerald-800">
                          Añade los tour leaders nuevos (o corrígelos) para
                          poder confirmar.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Avisos (amarillo) */}
                  {read.cancelledCount > 0 && (
                    <p className="text-xs text-neutral-500">
                      {read.cancelledCount} tour
                      {read.cancelledCount !== 1 ? "s" : ""} tachado
                      {read.cancelledCount !== 1 ? "s" : ""} omitido
                      {read.cancelledCount !== 1 ? "s" : ""}.
                    </p>
                  )}
                  {read.missingColumns.length > 0 && (
                    <div className="flex items-start gap-2 text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      <span>
                        Columnas no encontradas:{" "}
                        {read.missingColumns
                          .map((f) => FIELD_LABELS[f])
                          .join(", ")}
                      </span>
                    </div>
                  )}
                  {read.unknownColumns.length > 0 && (
                    <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2 space-y-1">
                      <div className="flex items-center gap-2 font-medium">
                        <AlertTriangle size={14} className="shrink-0" />
                        Columnas nuevas sin procesar (revisar con el
                        desarrollador):
                      </div>
                      {read.unknownColumns.map((c) => (
                        <div key={c.position} className="pl-6">
                          Columna {c.position}: {c.description}
                          {c.sample_values.length > 0 &&
                            ` (${c.sample_values.join(", ")})`}
                        </div>
                      ))}
                    </div>
                  )}
                  {(preview.summary.generatedIds > 0 ||
                    preview.summary.withoutOperator > 0) && (
                    <p className="text-xs text-neutral-500">
                      {preview.summary.generatedIds > 0 &&
                        `${preview.summary.generatedIds} con ID generado`}
                      {preview.summary.generatedIds > 0 &&
                        preview.summary.withoutOperator > 0 &&
                        " · "}
                      {preview.summary.withoutOperator > 0 &&
                        `${preview.summary.withoutOperator} sin operador`}
                    </p>
                  )}
                </div>

                {groups.map(([day, rows]) => (
                  <section key={day}>
                    <h3
                      className={`${PX} sm:!px-4 py-1.5 bg-neutral-50 text-[11px] font-extrabold uppercase tracking-[0.08em] text-neutral-600 sticky top-0 z-10`}
                    >
                      {formatDay(day)}
                    </h3>
                    {rows.map((r) => (
                      <PhotoRow
                        key={r.index}
                        row={r}
                        edited={!!items[r.index] && isEdited(items[r.index])}
                        newLeader={newLeaderRows.has(r.index)}
                        newType={newTypeRows.has(r.index)}
                        onEdit={() => setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                ))}

                {preview.rejected.length > 0 && (
                  <section>
                    <h3
                      className={`${PX} sm:!px-4 py-1.5 bg-error/10 text-[11px] font-extrabold uppercase tracking-[0.08em] text-error sticky top-0 z-10`}
                    >
                      Rechazados (no se suben)
                    </h3>
                    {preview.rejected.map((r) => (
                      <RejectedRow
                        key={`rej-${r.index}`}
                        row={r}
                        onEdit={() => setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                )}
              </div>
            )}

            {/* Hecho */}
            {step === "done" && confirmResult && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <div className="flex items-center gap-2 text-success bg-success/10 rounded-2xl px-3 py-2 text-sm">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>
                    {confirmResult.inserted} nuevo
                    {confirmResult.inserted !== 1 ? "s" : ""} guardado
                    {confirmResult.inserted !== 1 ? "s" : ""}
                    {confirmResult.filled > 0 &&
                      ` · ${confirmResult.filled} completado${
                        confirmResult.filled !== 1 ? "s" : ""
                      }`}
                    {confirmResult.unchanged > 0 &&
                      ` · ${confirmResult.unchanged} ya existía${
                        confirmResult.unchanged !== 1 ? "n" : ""
                      }`}
                    .
                  </span>
                </div>
                {confirmResult.rejected.length > 0 && (
                  <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                    {confirmResult.rejected.length} fila
                    {confirmResult.rejected.length !== 1 ? "s" : ""} rechazada
                    {confirmResult.rejected.length !== 1 ? "s" : ""} (no se
                    subieron).
                  </div>
                )}
              </div>
            )}

            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleImage(e.target.files?.[0] ?? null)}
            />
          </div>

          {/* Pie */}
          {step !== "pick" && (
            <div
              className={`grid grid-cols-2 gap-2 sm:gap-3 ${PX} pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 border-t border-neutral-100 shrink-0`}
            >
              {step === "done" ? (
                <button
                  onClick={onClose}
                  className="btn btn-primary col-span-2"
                >
                  Cerrar
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={reset}
                    disabled={busy}
                    className="btn btn-outline disabled:opacity-30"
                  >
                    Cambiar imagen
                  </button>

                  {inPreview ? (
                    <button
                      type="button"
                      onClick={handleConfirm}
                      disabled={!canConfirm}
                      className="btn btn-primary disabled:opacity-30 gap-2"
                    >
                      {step === "saving" ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Upload size={15} />
                      )}
                      {step === "saving" ? "Guardando..." : "Confirmar"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleContinue}
                      disabled={busy}
                      className="btn btn-primary gap-2"
                    >
                      {busy ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Sparkles size={15} />
                      )}
                      {busy ? "Procesando..." : "Continuar"}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal de edición: va después en el DOM y con z mayor, queda encima. */}
      {editingItem && editingIndex !== null && (
        <EditPhotoModal
          key={editingIndex}
          item={editingItem}
          edited={isEdited(editingItem)}
          onSave={(t) => saveEdit(editingIndex, t)}
          onRestore={() => restoreEdit(editingIndex)}
          onRemove={() => removeRow(editingIndex)}
          onClose={() => setEditingIndex(null)}
        />
      )}
    </>
  );
}
