import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  MessageCircle,
  Pencil,
  RotateCcw,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import {
  confirmWhatsappTours,
  previewWhatsappTours,
  type WhatsappConfirmResult,
  type WhatsappPreview,
  type WhatsappPreviewRow,
  type WhatsappRowAction,
} from "./Services/Whatsapptours.adapter";

interface AddTourWhatsappModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Se llama tras una importación correcta, para que la pantalla recargue tours.
  onImported?: () => void | Promise<void>;
}

type LeaderRow = { id: string; name: string; phone: string | null };
type ViewRow = WhatsappPreviewRow & {
  leader_phone?: string | null;
  leader_matched?: boolean;
};

const nameWords = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

const isClub60Type = (t: string) => /club.*60|60.*club/i.test(t);

type Step = "paste" | "preview" | "done";

// ─── EDICIONES DE LA ADMIN ──────────────────────────────────────────────────
// Solo se guardan los campos que la admin cambió respecto a lo que detectó el
// parser. Se envían a la edge en confirmWhatsappTours(text, year, overrides),
// indexadas por row.index. Cuando toques el adapter, mueve este tipo allí.
export type WhatsappRowOverride = {
  date?: string;
  tour_type?: string;
  operator?: string | null;
  period?: string | null;
  arrival?: string | null;
  pax?: number | null;
  leader?: string | null;
  notes?: string | null;
  leader_phone?: string | null;
};
type OverrideMap = Record<number, WhatsappRowOverride>;

const EDITABLE_FIELDS = [
  "date",
  "tour_type",
  "operator",
  "period",
  "arrival",
  "pax",
  "leader",
  "notes",
] as const;

const PERIODS = ["AM", "PM", "NT"];

const ACTION_BADGE: Record<WhatsappRowAction, [string, string]> = {
  insert: ["badge-success", "Nuevo"],
  fill: ["badge-info", "Completar"],
  unchanged: ["badge-ghost", "Sin cambios"],
  conflict: ["badge-error", "Conflicto"],
};

// Nombres legibles de los campos que la edge rellena / compara.
const FIELD_LABEL: Record<string, string> = {
  pax: "pax",
  arrival_time: "hora",
  notes: "notas",
  tour_operator_id: "operador",
  tour_leader_id: "guía correo",
  period: "periodo",
};

const fieldLabel = (f: string) => FIELD_LABEL[f] ?? f;

// Devuelve el guía solo si hay UN candidato claro.
function matchLeader(name: string, leaders: LeaderRow[]): LeaderRow | null {
  const words = nameWords(name);
  if (!words.length) return null;
  const hits = leaders.filter((l) => {
    const lw = nameWords(l.name);
    return words.every((w) => lw.includes(w));
  });
  if (hits.length === 1) return hits[0];
  const exact = hits.filter(
    (l) => nameWords(l.name).join(" ") === words.join(" "),
  );
  return exact.length === 1 ? exact[0] : null;
}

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

// ─── FILA DE LA VISTA PREVIA ────────────────────────────────────────────────
function PreviewRow({
  row,
  edited,
  onEdit,
}: {
  row: ViewRow;
  edited: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];
  const dimmed = row.action === "unchanged";

  return (
    <div
      className={`px-2 sm:px-4 py-3 border-b border-base-content/8 last:border-none ${
        dimmed ? "opacity-55" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold">{row.tour_type}</span>
        {row.operator && (
          <span className="text-xs opacity-60">· {row.operator}</span>
        )}
        {row.period && (
          <span className="badge badge-outline badge-xs">{row.period}</span>
        )}
        {row.arrival && (
          <span className="text-xs opacity-60">{row.arrival}</span>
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
            aria-label={`Editar ${row.tour_type}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>{row.pax != null ? `${row.pax} pax` : "pax sin indicar"}</span>
        <span>
          {row.leader ? `TL: ${row.leader}` : "TL sin indicar"}
          {row.leader_phone && (
            <span className="opacity-70"> · {row.leader_phone}</span>
          )}
          {row.leader_matched && (
            <span className="badge badge-success badge-outline badge-xs ml-1">
              En BD
            </span>
          )}
        </span>
        <span className="font-mono opacity-70">
          {row.service_id}
          {row.generated && row.action === "insert" ? " (generado)" : ""}
        </span>
      </div>

      {row.notes && (
        <p className="mt-1 text-xs opacity-60 line-clamp-2" title={row.notes}>
          {row.notes}
        </p>
      )}

      {row.action === "fill" && row.fillFields.length > 0 && (
        <p className="mt-1 text-xs text-info">
          Ya existe: se completará {row.fillFields.map(fieldLabel).join(", ")}.
        </p>
      )}

      {row.differs.map((d) => (
        <p key={d.field} className="mt-1 text-xs text-warning">
          {d.field.endsWith("_id")
            ? `El ${fieldLabel(d.field)} del mensaje es distinto al de la app (no se cambia).`
            : `${fieldLabel(d.field)}: en la app ${String(d.db)} · en el mensaje ${String(
                d.whatsapp,
              )} (no se cambia).`}
        </p>
      ))}

      {row.note && <p className="mt-1 text-xs text-error">{row.note}</p>}

      {row.assumptions.length > 0 && (
        <p className="mt-1 text-xs opacity-50">
          Por defecto: {row.assumptions.join("; ")}.
        </p>
      )}
    </div>
  );
}

// ─── RESUMEN EN CHIPS ───────────────────────────────────────────────────────
function SummaryChips({ preview }: { preview: WhatsappPreview }) {
  const s = preview.summary;
  const chips: [string, number, string][] = [
    ["Nuevos", s.toInsert, "badge-success"],
    ["A completar", s.toFill, "badge-info"],
    ["Sin cambios", s.unchanged, "badge-ghost"],
    ["Conflictos", s.conflicts, "badge-error"],
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {chips
        .filter(([, n]) => n > 0)
        .map(([label, n, cls]) => (
          <span key={label} className={`badge ${cls} gap-1`}>
            <strong>{n}</strong> {label}
          </span>
        ))}
    </div>
  );
}

// ─── MODAL DE EDICIÓN DE UN TOUR ────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado normal.
function EditTourModal({
  original,
  current,
  edited,
  onSave,
  onRestore,
  onClose,
}: {
  original: WhatsappPreviewRow;
  current: WhatsappPreviewRow;
  edited: boolean;
  onSave: (ov: WhatsappRowOverride) => void;
  onRestore: () => void;
  onClose: () => void;
}) {
  const [f, setF] = useState({
    date: current.date ?? "",
    tour_type: current.tour_type ?? "",
    operator: current.operator ?? "",
    period: current.period ?? "",
    arrival: current.arrival ?? "",
    pax: current.pax != null ? String(current.pax) : "",
    leader: current.leader ?? "",
    notes: current.notes ?? "",
  });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (k: keyof typeof f) => (v: string) =>
    setF((p) => ({ ...p, [k]: v }));

  function handleSave() {
    if (!f.date) return setErr("La fecha es obligatoria.");
    if (!f.tour_type.trim()) return setErr("El tipo de tour es obligatorio.");
    const paxStr = f.pax.trim();
    const pax = paxStr === "" ? null : Number(paxStr);
    if (pax !== null && (!Number.isInteger(pax) || pax < 0)) {
      return setErr("Los pax tienen que ser un número entero.");
    }

    const next = {
      date: f.date,
      tour_type: f.tour_type.trim(),
      operator: f.operator.trim() || null,
      period: f.period.trim() || null,
      arrival: f.arrival.trim() || null,
      pax,
      leader: f.leader.trim() || null,
      notes: f.notes.trim() || null,
    };

    // Solo se guarda lo que difiere de lo que detectó el parser.
    const ov: Record<string, unknown> = {};
    const orig = original as unknown as Record<string, unknown>;
    for (const k of EDITABLE_FIELDS) {
      const before = orig[k] ?? null;
      if (next[k] !== before) ov[k] = next[k];
    }
    onSave(ov as WhatsappRowOverride);
    onSave(ov as WhatsappRowOverride);
  }

  const input = "input input-bordered input-sm w-full rounded-xl";
  const label =
    "text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] mb-1 block";

  return (
    <div
      className="modal modal-open p-0 sm:p-4 items-stretch sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-edit-title"
    >
      <div className="modal-box p-0 flex flex-col overflow-hidden w-full h-dvh max-h-none max-w-none rounded-none sm:h-auto sm:max-h-[92dvh] sm:max-w-xl sm:rounded-2xl">
        <div className="flex items-center gap-3 px-2 sm:px-5 py-3 border-b border-base-content/10 shrink-0">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <Pencil size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <h2
              id="wa-edit-title"
              className="text-sm font-extrabold uppercase tracking-[0.1em]"
            >
              Editar tour
            </h2>
            <p className="text-[11px] opacity-45 mt-0.5 font-mono truncate">
              {original.service_id}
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

        <div className="flex-1 overflow-y-auto px-2 sm:px-5 py-4">
          {err && (
            <div className="alert alert-error text-sm py-2 mb-3">
              <AlertTriangle size={16} />
              <span>{err}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:gap-x-3">
            <div>
              <label htmlFor="e-date" className={label}>
                Fecha
              </label>
              <input
                id="e-date"
                type="date"
                value={f.date}
                onChange={(e) => set("date")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="e-period" className={label}>
                Periodo
              </label>
              <select
                id="e-period"
                value={f.period}
                onChange={(e) => set("period")(e.target.value)}
                className="select select-bordered select-sm w-full rounded-xl"
              >
                <option value="">Sin indicar</option>
                {PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2">
              <label htmlFor="e-type" className={label}>
                Tipo de tour
              </label>
              <input
                id="e-type"
                value={f.tour_type}
                onChange={(e) => set("tour_type")(e.target.value)}
                className={input}
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="e-op" className={label}>
                Operador
              </label>
              <input
                id="e-op"
                value={f.operator}
                onChange={(e) => set("operator")(e.target.value)}
                className={input}
              />
            </div>

            <div>
              <label htmlFor="e-pax" className={label}>
                Pax
              </label>
              <input
                id="e-pax"
                type="number"
                inputMode="numeric"
                min={0}
                value={f.pax}
                onChange={(e) => set("pax")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="e-arrival" className={label}>
                Hora
              </label>
              <input
                id="e-arrival"
                type="time"
                value={f.arrival}
                onChange={(e) => set("arrival")(e.target.value)}
                className={input}
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="e-leader" className={label}>
                Guía correo (TL)
              </label>
              <input
                id="e-leader"
                value={f.leader}
                onChange={(e) => set("leader")(e.target.value)}
                className={input}
              />
            </div>

            <div className="col-span-2">
              <label htmlFor="e-notes" className={label}>
                Notas
              </label>
              <textarea
                id="e-notes"
                value={f.notes}
                onChange={(e) => set("notes")(e.target.value)}
                className="textarea textarea-bordered w-full min-h-28 rounded-xl text-sm leading-snug"
              />
            </div>
          </div>

          <p className="mt-3 text-xs opacity-50">
            El ID del tour no se edita. Los cambios se aplican al importar.
          </p>
        </div>

        <div className="flex items-center gap-2 px-2 sm:px-5 py-3 border-t border-base-content/10 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {edited && (
            <button
              onClick={onRestore}
              className="btn btn-ghost btn-sm gap-1"
              type="button"
            >
              <RotateCcw size={14} /> Restaurar
            </button>
          )}
          <button onClick={onClose} className="btn btn-ghost btn-sm ml-auto">
            Cancelar
          </button>
          <button onClick={handleSave} className="btn btn-primary btn-sm">
            Guardar cambios
          </button>
        </div>
      </div>

      <div
        className="modal-backdrop bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />
    </div>
  );
}

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────
export default function AddTourWhatsappModal({
  isOpen,
  onClose,
  onImported,
}: AddTourWhatsappModalProps) {
  const currentYear = new Date().getFullYear();

  const [step, setStep] = useState<Step>("paste");
  const [text, setText] = useState("");
  const [year, setYear] = useState<number>(currentYear);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<WhatsappPreview | null>(null);
  const [result, setResult] = useState<WhatsappConfirmResult | null>(null);

  // Ediciones de la admin, por row.index. Valen solo para el texto con el que
  // se generó la vista previa (editsFor): si el texto cambia, se descartan.
  const [edits, setEdits] = useState<OverrideMap>({});
  const [editsFor, setEditsFor] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const [leaders, setLeaders] = useState<LeaderRow[]>([]);

  useEffect(() => {
    if (step !== "preview" || leaders.length) return;
    (async () => {
      const { data: prov } = await supabase
        .from("providers")
        .select("id")
        .ilike("name", "%visolume%")
        .limit(1)
        .maybeSingle();
      if (!prov?.id) return; // sin proveedor no se empareja nada

      const { data } = await supabase
        .from("tour_leaders")
        .select("id, name, phone")
        .eq("provider_id", prov.id);
      setLeaders((data ?? []) as LeaderRow[]);
    })();
  }, [step, leaders.length]);

  // Al cerrar se limpia todo, para que la próxima vez empiece en blanco.
  useEffect(() => {
    if (isOpen) return;
    setStep("paste");
    setText("");
    setYear(currentYear);
    setLoading(false);
    setError(null);
    setPreview(null);
    setResult(null);
    setEdits({});
    setEditsFor("");
    setEditingIndex(null);
    setLeaders([]);
  }, [isOpen, currentYear]);

  function handleClose() {
    if (loading) return; // no se cierra a mitad de una petición
    onClose();
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      // Con el modal de edición abierto, Escape cierra solo ese.
      if (e.key === "Escape" && !loading && editingIndex === null) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, loading, onClose, editingIndex]);

  // Filas con las ediciones ya aplicadas (lo que ve la admin).
  const autoMatches = useMemo(() => {
    const map: Record<
      number,
      { leader: string; leader_phone: string | null; leader_matched: true }
    > = {};
    if (!leaders.length) return map;
    for (const r of preview?.rows ?? []) {
      if (!r.leader || isClub60Type(r.tour_type)) continue;
      const hit = matchLeader(r.leader, leaders);
      if (hit)
        map[r.index] = {
          leader: hit.name,
          leader_phone: hit.phone,
          leader_matched: true,
        };
    }
    return map;
  }, [preview, leaders]);

  // Lo detectado + emparejado con la BD (base sobre la que edita la admin)
  const baseRows = useMemo(
    () =>
      (preview?.rows ?? []).map((r) => ({
        ...r,
        ...(autoMatches[r.index] ?? {}),
      })) as ViewRow[],
    [preview, autoMatches],
  );

  // Lo que ve la admin: base + sus ediciones
  const viewRows = useMemo(
    () =>
      baseRows.map((r) => {
        const e = edits[r.index];
        if (!e) return r;
        return {
          ...r,
          ...e,
          ...("leader" in e
            ? { leader_phone: null, leader_matched: false }
            : {}),
        };
      }) as ViewRow[],
    [baseRows, edits],
  );

  // Lo que se manda a la edge
  const overrides = useMemo(() => {
    const out: Record<number, WhatsappRowOverride> = {};
    for (const [i, m] of Object.entries(autoMatches)) {
      out[+i] = { leader: m.leader, leader_phone: m.leader_phone };
    }
    for (const [i, e] of Object.entries(edits)) {
      out[+i] = {
        ...(out[+i] ?? {}),
        ...e,
        ...("leader" in e ? { leader_phone: null } : {}),
      };
    }
    return out;
  }, [autoMatches, edits]);

  const rowsByDay = useMemo(() => {
    const map = new Map<string, ViewRow[]>();
    for (const r of viewRows) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [viewRows]);

  const actionable =
    (preview?.summary.toInsert ?? 0) + (preview?.summary.toFill ?? 0);
  const editedCount = Object.keys(edits).length;

  const editingOriginal =
    editingIndex !== null
      ? baseRows.find((r) => r.index === editingIndex)
      : undefined;
  const editingCurrent =
    editingIndex !== null
      ? viewRows.find((r) => r.index === editingIndex)
      : undefined;

  async function handlePaste() {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setText(clip);
      else setError("El portapapeles está vacío.");
    } catch {
      setError("No pude leer el portapapeles. Pega el texto con Ctrl+V.");
    }
  }

  async function handlePreview() {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    try {
      setPreview(await previewWhatsappTours(text, year));
      // Si el texto es el mismo, se conservan las ediciones; si no, se limpian.
      if (text !== editsFor) {
        setEdits({});
        setEditsFor(text);
      }
      setStep("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      // ⚠️ El 3.er parámetro es nuevo: hay que añadirlo al adapter y a la edge.
      const res = await confirmWhatsappTours(text, year, overrides);
      setResult(res);
      setStep("done");
      await onImported?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  function saveEdit(index: number, ov: WhatsappRowOverride) {
    setEdits((prev) => {
      const next = { ...prev };
      if (Object.keys(ov).length === 0) delete next[index];
      else next[index] = ov;
      return next;
    });
    setEditingIndex(null);
  }

  function restoreEdit(index: number) {
    setEdits((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
    setEditingIndex(null);
  }

  if (!isOpen) return null;

  const sheet = result?.sheet;

  return (
    <>
      <div
        className="modal modal-open p-0 sm:p-4 items-stretch sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-modal-title"
      >
        {/* Móvil: pantalla completa y sin márgenes. Portátil: modal centrado. */}
        <div className="modal-box p-0 flex flex-col overflow-hidden w-full h-dvh max-h-none max-w-none rounded-none sm:h-auto sm:max-h-[92dvh] sm:max-w-3xl sm:rounded-2xl">
          {/* ── Cabecera ── */}
          <div className="flex items-center gap-3 px-2 sm:px-5 py-3 sm:py-4 border-b border-base-content/10 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-emerald-100 text-emerald-600">
              <MessageCircle size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <h2
                id="wa-modal-title"
                className="text-sm font-extrabold uppercase tracking-[0.1em]"
              >
                Añadir tours desde WhatsApp
              </h2>
              <p className="text-[11px] opacity-45 mt-0.5">
                Visolume · pega el mensaje tal cual lo recibes
              </p>
            </div>
            <button
              onClick={handleClose}
              disabled={loading}
              className="btn btn-ghost btn-sm btn-square disabled:opacity-40"
              aria-label="Cerrar"
            >
              <X size={16} />
            </button>
          </div>

          {/* ── Contenido ── */}
          <div className="flex-1 overflow-y-auto">
            {error && (
              <div className="alert alert-error rounded-none text-sm py-2.5 px-2 sm:px-4">
                <AlertTriangle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* Paso 1: pegar */}
            {step === "paste" && (
              <div className="p-2 sm:p-5 flex flex-col gap-3 min-h-full">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="wa-text"
                    className="text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] flex-1"
                  >
                    Mensaje
                  </label>
                  <button
                    onClick={handlePaste}
                    disabled={loading}
                    className="btn btn-ghost btn-xs gap-1"
                  >
                    <ClipboardPaste size={13} /> Pegar
                  </button>
                </div>
                <textarea
                  id="wa-text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={
                    "OCTUBRE\n\n01/10\n\n🔹 Brujas V.E. – SPT\n• 33 pax\n• Expediente: 429139\n• TL: Domingo Martínez"
                  }
                  className="textarea textarea-bordered w-full flex-1 min-h-64 rounded-xl bg-base-100 text-sm font-mono leading-snug"
                  autoFocus
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <label
                    htmlFor="wa-year"
                    className="text-[11px] font-bold opacity-40 uppercase tracking-[0.08em]"
                  >
                    Año
                  </label>
                  <input
                    id="wa-year"
                    type="number"
                    min={currentYear - 1}
                    max={currentYear + 2}
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="input input-bordered input-sm w-24 rounded-xl"
                  />
                  <span className="text-xs opacity-40">
                    El mensaje trae día y mes; el año se toma de aquí.
                  </span>
                </div>
              </div>
            )}

            {/* Paso 2: vista previa */}
            {step === "preview" && preview && (
              <div className="flex flex-col">
                <div className="px-2 sm:px-5 py-3 border-b border-base-content/8 flex flex-col gap-2">
                  <SummaryChips preview={preview} />
                  {editedCount > 0 && (
                    <p className="text-xs text-primary">
                      {editedCount} tour{editedCount === 1 ? "" : "s"} editado
                      {editedCount === 1 ? "" : "s"} a mano.
                    </p>
                  )}
                  {preview.summary.generatedIds > 0 && (
                    <p className="text-xs opacity-50">
                      {preview.summary.generatedIds} tour
                      {preview.summary.generatedIds === 1 ? "" : "s"} sin
                      expediente: se les asignará un ID generado.
                    </p>
                  )}
                  {preview.warnings.map((w) => (
                    <p key={w} className="text-xs text-warning flex gap-1.5">
                      <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                      {w}
                    </p>
                  ))}
                  {preview.ignored.length > 0 && (
                    <details className="text-xs opacity-60">
                      <summary className="cursor-pointer">
                        Líneas ignoradas ({preview.ignored.length})
                      </summary>
                      <ul className="mt-1 list-disc pl-5">
                        {preview.ignored.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>

                {rowsByDay.map(([day, rows]) => (
                  <section key={day}>
                    <h3 className="px-2 sm:px-4 py-1.5 bg-base-200 text-[11px] font-extrabold uppercase tracking-[0.08em] opacity-70 sticky top-0 z-10">
                      {formatDay(day)}
                    </h3>
                    {rows.map((r) => (
                      <PreviewRow
                        key={r.index}
                        row={r}
                        edited={r.index in edits}
                        onEdit={() => setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                ))}
              </div>
            )}

            {/* Paso 3: resultado */}
            {step === "done" && result && (
              <div className="p-2 sm:p-5 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    size={20}
                    className={
                      result.errors.length ? "text-warning" : "text-success"
                    }
                  />
                  <span className="text-sm font-bold">
                    {result.errors.length
                      ? "Importación terminada con errores"
                      : "Importación terminada"}
                  </span>
                </div>

                <ul className="text-sm flex flex-col gap-1">
                  <li>
                    <strong>{result.inserted}</strong> tours creados
                  </li>
                  <li>
                    <strong>{result.filled}</strong> tours completados
                  </li>
                  <li>
                    <strong>{result.unchanged}</strong> sin cambios
                  </li>
                  {result.conflicts.length > 0 && (
                    <li className="text-error">
                      <strong>{result.conflicts.length}</strong> con conflicto
                      (no se crearon)
                    </li>
                  )}
                </ul>

                {result.conflicts.map((c) => (
                  <p key={c.index} className="text-xs text-error">
                    {formatDay(c.date)} · {c.tour_type}: {c.note}
                  </p>
                ))}

                {result.errors.length > 0 && (
                  <div className="alert alert-error text-sm py-2.5 items-start">
                    <AlertTriangle size={16} className="mt-0.5" />
                    <ul className="list-disc pl-4">
                      {result.errors.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Estado del Sheet */}
                <div className="rounded-xl border border-base-content/10 px-3 py-2.5 text-sm">
                  <span className="text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] block mb-1">
                    Sheet de Visolume
                  </span>
                  {sheet?.error ? (
                    <p className="text-warning">
                      Los tours están en la app, pero no pude crear sus filas en
                      el Sheet: {sheet.error}
                    </p>
                  ) : sheet?.skipped ? (
                    <p className="opacity-70">
                      No se tocó el Sheet
                      {sheet.reason ? ` (${sheet.reason})` : ""}.
                    </p>
                  ) : (
                    <>
                      <p>
                        <strong>{sheet?.created ?? 0}</strong> filas nuevas ·{" "}
                        <strong>{sheet?.existed ?? 0}</strong> ya estaban
                      </p>
                      {(sheet?.failed ?? []).map((f) => (
                        <p
                          key={f.serviceId}
                          className="text-xs text-warning mt-1"
                        >
                          {f.serviceId}: {f.reason}
                        </p>
                      ))}
                    </>
                  )}
                </div>

                {result.warnings.map((w) => (
                  <p key={w} className="text-xs text-warning">
                    {w}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* ── Pie ── */}
          <div className="flex items-center gap-2 px-2 sm:px-5 py-3 border-t border-base-content/10 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {step === "paste" && (
              <>
                <button
                  onClick={handleClose}
                  disabled={loading}
                  className="btn btn-ghost btn-sm"
                >
                  Cancelar
                </button>
                <button
                  onClick={handlePreview}
                  disabled={loading || !text.trim()}
                  className="btn btn-primary btn-sm ml-auto gap-2"
                >
                  {loading && <Loader2 size={14} className="animate-spin" />}
                  Revisar
                </button>
              </>
            )}

            {step === "preview" && (
              <>
                <button
                  onClick={() => {
                    setError(null);
                    setStep("paste");
                  }}
                  disabled={loading}
                  className="btn btn-ghost btn-sm gap-1"
                >
                  <ArrowLeft size={14} /> Editar texto
                </button>
                <button
                  onClick={handleConfirm}
                  disabled={loading || actionable === 0}
                  className="btn btn-primary btn-sm ml-auto gap-2"
                >
                  {loading && <Loader2 size={14} className="animate-spin" />}
                  {actionable === 0
                    ? "Nada que importar"
                    : `Importar ${actionable} tour${actionable === 1 ? "" : "s"}`}
                </button>
              </>
            )}

            {step === "done" && (
              <button
                onClick={handleClose}
                className="btn btn-primary btn-sm ml-auto"
              >
                Cerrar
              </button>
            )}
          </div>
        </div>

        <div
          className="modal-backdrop bg-black/40"
          onClick={handleClose}
          aria-hidden="true"
        />
      </div>

      {/* Modal de edición: va después en el DOM, así queda por encima. */}
      {editingOriginal && editingCurrent && (
        <EditTourModal
          key={editingOriginal.index}
          original={editingOriginal}
          current={editingCurrent}
          edited={editingOriginal.index in edits}
          onSave={(ov) => saveEdit(editingOriginal.index, ov)}
          onRestore={() => restoreEdit(editingOriginal.index)}
          onClose={() => setEditingIndex(null)}
        />
      )}
    </>
  );
}
