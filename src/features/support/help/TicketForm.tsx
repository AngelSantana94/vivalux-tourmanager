import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, ImagePlus, Loader2, X } from "lucide-react";
import { fetchTours } from "../../../shared/domain/tours";
import {
  MAX_PHOTOS,
  SupportError,
  TICKET_CATEGORIES,
  createTicket,
  fetchMyTickets,
  uploadTicketPhoto,
  type AgentTicketDraft,
  type SupportTicket,
  type TicketCategory,
  type TicketKind,
  type TicketPriority,
} from "../services/support.adapter";
import { formatShortDate } from "../formatDate";
import { AGENT } from "./constants";

interface Props {
  kind: TicketKind;
  draft: AgentTicketDraft;
  chatSummary: string;
  onSent: (number: number | null) => void;
}

// Formulario de revisión y envío del ticket (incidencia o sugerencia).
export default function TicketForm({ kind, draft, chatSummary, onSent }: Props) {
  const { t, i18n } = useTranslation("support");
  const [subject, setSubject] = useState(draft.subject);
  const [description, setDescription] = useState(draft.description);
  const [category, setCategory] = useState<TicketCategory>(draft.category);
  const [priority, setPriority] = useState<TicketPriority>(draft.priority);
  const [tourId, setTourId] = useState<string | null>(null);
  const [tours, setTours] = useState<{ id: string; label: string }[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Tours cercanos (−14 / +30 días) para relacionar la incidencia con uno.
  useEffect(() => {
    if (kind !== "incident") return;
    fetchTours()
      .then((all) => {
        const from = new Date();
        from.setDate(from.getDate() - 14);
        const to = new Date();
        to.setDate(to.getDate() + 30);
        const f = from.toLocaleDateString("sv-SE");
        const tt = to.toLocaleDateString("sv-SE");
        setTours(
          all
            .filter((e) => {
              const d = String(e.date).slice(0, 10);
              return d >= f && d <= tt;
            })
            .sort((a, b) => String(a.date).localeCompare(String(b.date)))
            .slice(0, 30)
            .map((e) => ({
              id: e.id,
              label: `${formatShortDate(String(e.date).slice(0, 10), i18n.language)} · ${e.tour}`,
            })),
        );
      })
      .catch(() => {});
  }, [kind, i18n.language]);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const addFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    // FileList es "viva": al vaciar el input más abajo, quedaría en 0 archivos
    // antes de que React ejecute el updater de setFiles. Se copia ANTES.
    const picked = Array.from(list);
    setFiles((p) => [...p, ...picked].slice(0, MAX_PHOTOS));
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    setErr(null);
    if (subject.trim().length < 3 || description.trim().length < 3) {
      setErr(t("errors.required"));
      return;
    }
    setBusy(true);
    try {
      const paths: string[] = [];
      for (const f of files) paths.push(await uploadTicketPhoto(f));
      const id = await createTicket({
        kind,
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority: kind === "incident" ? priority : "normal",
        tourId,
        photos: paths,
        chatSummary,
      });
      // el número se lee de la lista (el id es un uuid)
      const mine = await fetchMyTickets().catch(() => [] as SupportTicket[]);
      onSent(mine.find((x) => x.id === id)?.number ?? null);
    } catch (e) {
      setErr(
        e instanceof SupportError
          ? t(`errors.${e.code}`)
          : (e as Error).message || t("errors.send"),
      );
    } finally {
      setBusy(false);
    }
  };

  const seg = (active: boolean) =>
    `flex-1 px-2 py-2 text-xs font-semibold rounded-lg transition ${
      active
        ? "bg-teal-500 text-white"
        : "bg-base-200 text-base-content/70 hover:bg-base-300"
    }`;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3.5">
      <div>
        <label className="text-[11px] font-semibold opacity-60">
          {t("help.form.subject")}
        </label>
        <input
          value={subject}
          maxLength={140}
          onChange={(e) => setSubject(e.target.value)}
          className="mt-1 w-full bg-base-200 rounded-xl px-3 py-2.5 text-sm outline-none"
        />
      </div>
      <div>
        <label className="text-[11px] font-semibold opacity-60">
          {t("help.form.description")}
        </label>
        <textarea
          value={description}
          maxLength={4000}
          rows={5}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full bg-base-200 rounded-xl px-3 py-2.5 text-sm outline-none resize-none"
        />
      </div>

      <div>
        <label className="text-[11px] font-semibold opacity-60">
          {t("help.form.topic")}
        </label>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {TICKET_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`${seg(category === c)} flex-none px-3`}
            >
              {t(`category.${c}`)}
            </button>
          ))}
        </div>
      </div>

      {kind === "incident" && (
        <>
          <div>
            <label className="text-[11px] font-semibold opacity-60">
              {t("help.form.urgency")}
            </label>
            <div className="mt-1 flex gap-1.5">
              <button
                type="button"
                onClick={() => setPriority("normal")}
                className={seg(priority === "normal")}
              >
                {t("priority.normal")}
              </button>
              <button
                type="button"
                onClick={() => setPriority("urgent")}
                className={`flex-1 px-2 py-2 text-xs font-semibold rounded-lg transition ${
                  priority === "urgent"
                    ? "bg-rose-500 text-white"
                    : "bg-base-200 text-base-content/70 hover:bg-base-300"
                }`}
              >
                {t("help.form.urgentWithTour")}
              </button>
            </div>
          </div>

          {tours.length > 0 && (
            <div>
              <label className="text-[11px] font-semibold opacity-60">
                {t("help.form.relatedTour")}
              </label>
              <div className="mt-1 flex gap-1.5 overflow-x-auto pb-1">
                {tours.map((tour) => (
                  <button
                    key={tour.id}
                    type="button"
                    onClick={() => setTourId(tourId === tour.id ? null : tour.id)}
                    className={`shrink-0 max-w-[200px] truncate ${seg(tourId === tour.id)} flex-none px-3`}
                  >
                    {tour.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-semibold opacity-60">
              {t("help.form.photos", { max: MAX_PHOTOS })}
            </label>
            <div className="mt-1 flex flex-wrap gap-2">
              {previews.map((u, i) => (
                <div
                  key={u}
                  className="relative w-16 h-16 rounded-xl overflow-hidden bg-base-200"
                >
                  <img src={u} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setFiles((p) => p.filter((_, k) => k !== i))}
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center"
                    aria-label={t("help.form.removePhoto")}
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
              {files.length < MAX_PHOTOS && (
                <>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-16 h-16 rounded-xl border border-dashed border-base-content/25 flex flex-col items-center justify-center gap-0.5 text-base-content/50 hover:bg-base-200"
                  >
                    {files.length === 0 ? (
                      <Camera size={18} />
                    ) : (
                      <ImagePlus size={18} />
                    )}
                    <span className="text-[9px]">{t("help.form.addPhoto")}</span>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => addFiles(e.target.files)}
                  />
                </>
              )}
            </div>
          </div>
        </>
      )}

      {err && <p className="text-xs text-error">{err}</p>}
      <button
        onClick={submit}
        disabled={busy}
        className="btn bg-gradient-to-r from-teal-500 to-emerald-500 text-white border-none disabled:opacity-50 mt-auto"
      >
        {busy ? (
          <Loader2 size={16} className="animate-spin" />
        ) : kind === "suggestion" ? (
          t("help.form.sendSuggestion")
        ) : (
          t("help.form.sendIncident")
        )}
      </button>
      <p className="text-[10px] opacity-50 text-center -mt-1">
        {t("help.form.note", { agent: AGENT })}
      </p>
    </div>
  );
}
