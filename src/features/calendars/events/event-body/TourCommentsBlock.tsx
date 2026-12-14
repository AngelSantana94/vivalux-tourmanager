import { useCallback, useEffect, useState } from "react";
import { Loader2, Lock, MessageSquareText, Pencil, Plus } from "lucide-react";
import {
  fetchTourComments,
  saveTourComment,
  type TourGuideComment,
} from "../../../../shared/domain/tours";
import { SECTION_CARD } from "./constants";

const BTN =
  "btn btn-md sm:btn-sm rounded-xl gap-1.5 font-semibold active:scale-[0.97] transition-transform";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

// ─── COMENTARIO INTERNO (privado: su autor + la admin) ─────────────────────
// Cada guía escribe SOLO el suyo; nadie puede escribir por otro, ni la admin.
// La admin ve el de todos los guías; un guía solo ve el suyo (lo garantiza la
// BD, no este componente).
export default function TourCommentsBlock({
  tourId,
  isAdmin,
  guideId,
  canWrite,
}: {
  tourId: string;
  isAdmin: boolean;
  guideId: string | null;
  canWrite: boolean;
}) {
  const [items, setItems] = useState<TourGuideComment[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchTourComments(tourId));
    } catch (err) {
      console.error("Error cargando comentarios internos:", err);
      setItems([]);
    }
  }, [tourId]);

  useEffect(() => {
    void load();
  }, [load]);

  const mine = guideId
    ? (items?.find((i) => i.guideId === guideId) ?? null)
    : null;
  const others = (items ?? []).filter((i) => i.guideId !== guideId);

  async function persist(text: string) {
    setSaving(true);
    setError(null);
    try {
      await saveTourComment(tourId, text);
      await load();
      setEditing(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar el comentario",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={SECTION_CARD}>
      <div className="flex items-center gap-3 px-3 sm:px-5 py-4 border-b border-base-content/8">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-violet-50 text-violet-600">
          <MessageSquareText size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-xs font-extrabold uppercase tracking-[0.1em] block">
            Comentario interno
          </span>
          <span className="text-[11px] opacity-40 mt-0.5 flex items-center gap-1">
            <Lock size={10} />
            Privado
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 px-3 sm:px-5 py-4">
        {items === null ? (
          <div className="flex items-center gap-2 text-sm opacity-40">
            <Loader2 size={14} className="animate-spin" />
            Cargando...
          </div>
        ) : (
          <>
            {/* ── Mi comentario (solo quien está asignado al tour) ── */}
            {canWrite &&
              (editing ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    autoFocus
                    rows={4}
                    maxLength={2000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Escribe aquí tu comentario sobre este tour..."
                    className="textarea textarea-bordered w-full rounded-xl bg-base-100 text-sm"
                  />
                  {error && <p className="text-xs text-error">{error}</p>}
                  <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                    {mine && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void persist("")}
                        className={`${BTN} btn-ghost text-error sm:mr-auto`}
                      >
                        Eliminar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setEditing(false);
                        setError(null);
                      }}
                      className={`${BTN} btn-outline`}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={saving || draft.trim() === ""}
                      onClick={() => void persist(draft)}
                      className={`${BTN} btn-primary`}
                    >
                      {saving && <Loader2 size={14} className="animate-spin" />}
                      Guardar
                    </button>
                  </div>
                </div>
              ) : mine ? (
                <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="flex-1 min-w-0 whitespace-pre-wrap break-words text-sm text-slate-700">
                      {mine.comment}
                    </p>
                    <button
                      type="button"
                      aria-label="Editar comentario"
                      onClick={() => {
                        setDraft(mine.comment);
                        setEditing(true);
                      }}
                      className="w-9 h-9 rounded-full bg-white border border-violet-100 text-violet-600 flex items-center justify-center shrink-0 active:scale-95 transition"
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                  <span className="mt-2 block text-[10px] font-bold uppercase tracking-wide text-violet-400">
                    {fmt(mine.updatedAt)}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-base-content/15 p-4 text-center">
                  <p className="text-xs leading-relaxed text-base-content/50">
                    Solo será visible para ti y para la administración. Los
                    demás guías del tour no podrán verlo.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft("");
                      setEditing(true);
                    }}
                    className={`${BTN} btn-outline w-full sm:w-auto`}
                  >
                    <Plus size={14} />
                    Añadir comentario
                  </button>
                </div>
              ))}

            {/* ── Comentarios de los guías (solo la admin) ── */}
            {isAdmin &&
              others.map((c) => (
                <div
                  key={c.guideId}
                  className="rounded-2xl border border-base-content/10 bg-base-200/40 p-3 sm:p-4"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">
                      {c.guideName}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide opacity-40 shrink-0">
                      {fmt(c.updatedAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-base-content/80">
                    {c.comment}
                  </p>
                </div>
              ))}

            {isAdmin && !canWrite && others.length === 0 && (
              <p className="text-xs text-base-content/40">
                Ningún guía ha dejado comentarios en este tour. Los guías pueden
                añadir uno y solo lo verán ellos y la administración.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
