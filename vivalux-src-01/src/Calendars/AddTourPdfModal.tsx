import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
// ⚠️ AJUSTA ESTA RUTA a la carpeta donde esté tu Supabase.adapter.ts
// (es la misma que usa AddTourPhotoModal).
import { supabase } from "../Calendars/Services/Supabase.adapter";

interface AddTourPdfModalProps {
  onClose: () => void;
}

// ─── TIPOS (espejo de lo que devuelve la edge import-tour-pdf) ───────────────
type Period = "AM" | "PM" | "NT" | "FULLDAY";
type SheetKey = "bruselas" | "brujas";

type Step =
  | "pick"
  | "ready"
  | "reading"
  | "checking"
  | "preview"
  | "saving"
  | "done"
  | "error";

// Todo lo que se puede editar a mano de un día.
type PdfTour = {
  service_id: string | null;
  date: string | null;
  city: string | null;
  tour_type: string | null;
  pax: number | null;
  period: Period;
  meeting_point: string | null;
  visita_o_tour: string | null;
  almuerzo: string | null;
  cena: string | null;
  transporte: string | null;
  contacto_transporte: string | null;
  notes: string | null;
  guide: string | null;
  phone: string | null;
};

type Settings = { operator: string; sheet: SheetKey; language: string };

type Change = {
  field: string;
  label: string;
  kind: "fill" | "update";
  from: unknown;
  to: unknown;
};

type PreviewRow = {
  index: number;
  service_id: string;
  generated: boolean;
  date: string;
  city: string | null;
  tour_type: string | null;
  pax: number | null;
  period: Period;
  meeting_point: string | null;
  visita_o_tour: string | null;
  almuerzo: string | null;
  cena: string | null;
  transporte: string | null;
  notes: string | null;
  leaderName: string | null;
  phone: string | null;
  action: "insert" | "update" | "fill" | "unchanged";
  changes: Change[];
  note: string | null;
  warnings: string[];
};

type RejectedRow = {
  index: number;
  service_id: string | null;
  date: string | null;
  city: string | null;
  reason: string;
};

type Preview = {
  rows: PreviewRow[];
  rejected: RejectedRow[];
  newLeaders: string[];
  newOperator: boolean;
  summary: {
    toInsert: number;
    toUpdate: number;
    toFill: number;
    unchanged: number;
    rejected: number;
    generatedIds: number;
  };
};

type ReadResult = {
  file_code: string | null;
  total_pax: number | null;
  tours: PdfTour[];
};

type ConfirmResult = {
  success: boolean;
  inserted: number;
  updated: number;
  filled: number;
  unchanged: number;
  rejected: RejectedRow[];
  errors: string[];
  sheet: {
    ok: boolean;
    created: number;
    existed: number;
    skipped: boolean;
    error: string | null;
    failed: { serviceId: string; reason: string }[];
  };
};

// Cada día: `cur` es lo que se envía a la edge (con las ediciones de la
// coordinadora) y `orig` lo que leyó la IA, para marcar "Editado" y restaurar.
type Item = { cur: PdfTour; orig: PdfTour };

// ─── CONSTANTES ──────────────────────────────────────────────────────────────
const FUNCTION_NAME = "import-tour-pdf";
const DEFAULT_OPERATOR = "MOSA";
const DEFAULT_LANGUAGE = "Español";
const MAX_FILE_MB = 10;
const LANGUAGES = [
  "Español",
  "Inglés",
  "Francés",
  "Portugués",
  "Italiano",
  "Alemán",
  "Neerlandés",
];

const SHEET_OPTIONS: { value: SheetKey; label: string }[] = [
  { value: "bruselas", label: "Agenda Bruselas" },
  { value: "brujas", label: "Agenda Brujas" },
];

const PERIODS: { value: Period; label: string; hint: string }[] = [
  { value: "AM", label: "AM", hint: "Mañana" },
  { value: "PM", label: "PM", hint: "Tarde" },
  { value: "NT", label: "NT", hint: "Sin hora" },
  { value: "FULLDAY", label: "FULLDAY", hint: "Día completo" },
];

const ACTION_BADGE = {
  insert: ["badge-success", "Nuevo"],
  update: ["badge-warning", "Actualiza"],
  fill: ["badge-info", "Completa datos"],
  unchanged: ["badge-ghost", "Ya existe"],
} as const;

const TEXT_FIELDS: (keyof PdfTour)[] = [
  "service_id",
  "date",
  "city",
  "tour_type",
  "pax",
  "period",
  "meeting_point",
  "visita_o_tour",
  "almuerzo",
  "cena",
  "transporte",
  "contacto_transporte",
  "notes",
  "guide",
  "phone",
];
const isEdited = (it: Item) =>
  TEXT_FIELDS.some((f) => (it.cur[f] ?? null) !== (it.orig[f] ?? null));

// Márgenes laterales mínimos en móvil.
const PX = "px-1.5 sm:px-5";

const errText = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const s = d.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const short = (v: unknown, max = 70) => {
  const s = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max)}…` : s || "(vacío)";
};

function blankTour(): PdfTour {
  return {
    service_id: null,
    date: null,
    city: null,
    tour_type: "Privado",
    pax: null,
    period: "NT",
    meeting_point: null,
    visita_o_tour: null,
    almuerzo: null,
    cena: null,
    transporte: null,
    contacto_transporte: null,
    notes: null,
    guide: null,
    phone: null,
  };
}

// Llama a la edge y devuelve el motivo real si falla.
async function callEdge<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body,
  });
  if (error) {
    let message = error.message;
    try {
      const b = await (error as { context?: Response }).context?.json();
      if (b?.error) message = b.error;
    } catch {
      // sin detalle adicional
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("No pude leer el archivo."));
    reader.readAsDataURL(file);
  });
}

// ─── AJUSTES (operador / agenda / idioma) ────────────────────────────────────
function SettingsCard({
  settings,
  disabled,
  onChange,
  onCommit,
}: {
  settings: Settings;
  disabled: boolean;
  onChange: (next: Settings) => void;
  /** Se llama cuando un cambio debe recalcular la vista previa. */
  onCommit: (next: Settings) => void;
}) {
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";
  return (
    <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-2.5 flex flex-col gap-2.5">
      <div>
        <span className={label}>Agenda donde se anotan los tours</span>
        <div className="grid grid-cols-2 gap-2">
          {SHEET_OPTIONS.map((o) => (
            <label
              key={o.value}
              className={`flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 transition ${
                settings.sheet === o.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-neutral-200 bg-white hover:bg-neutral-100"
              } ${disabled ? "opacity-50 pointer-events-none" : ""}`}
            >
              <input
                type="radio"
                name="pdf-sheet"
                className="radio radio-primary radio-xs"
                checked={settings.sheet === o.value}
                disabled={disabled}
                onChange={() => {
                  const next = { ...settings, sheet: o.value };
                  onChange(next);
                  onCommit(next);
                }}
              />
              <span className="text-sm font-bold">{o.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="pdf-operator" className={label}>
            Operador
          </label>
          <input
            id="pdf-operator"
            value={settings.operator}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...settings, operator: e.target.value })
            }
            onBlur={() => onCommit(settings)}
            className="input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300"
          />
        </div>
        <div>
          <label htmlFor="pdf-language" className={label}>
            Idioma
          </label>
          <select
            id="pdf-language"
            value={settings.language}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...settings, language: e.target.value })
            }
            className="select select-bordered select-sm w-full rounded-xl bg-white border-neutral-300"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

// ─── FILA DE LA VISTA PREVIA ────────────────────────────────────────────────
function DayRow({
  row,
  edited,
  newLeader,
  onEdit,
}: {
  row: PreviewRow;
  edited: boolean;
  newLeader: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];
  const detail = [row.note, ...row.warnings].filter(Boolean).join(" · ");
  const hasBody =
    row.meeting_point ||
    row.notes ||
    row.almuerzo ||
    row.cena ||
    row.transporte;

  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 last:border-none ${
        row.action === "unchanged" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold">{row.city ?? "Sin ciudad"}</span>
        <span
          className={`text-xs ${row.tour_type ? "opacity-60" : "text-warning"}`}
        >
          · {row.tour_type ?? "Sin tipo"}
        </span>
        <span className="badge badge-outline badge-xs">{row.period}</span>
        {row.pax != null && (
          <span className="text-xs opacity-60">{row.pax} pax</span>
        )}
        {edited && (
          <span className="badge badge-primary badge-outline badge-xs">
            Editado
          </span>
        )}
        {newLeader && (
          <span className="badge badge-xs border-emerald-300 bg-emerald-50 text-emerald-700">
            Guía nuevo
          </span>
        )}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <span className={`badge badge-sm ${badgeCls}`}>{badgeText}</span>
          <button
            type="button"
            onClick={onEdit}
            className="btn btn-ghost btn-xs gap-1"
            aria-label={`Editar ${row.city ?? "día"}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 text-xs opacity-70 font-mono break-all">
        {row.service_id}
        {row.generated ? " (generado)" : ""}
      </div>
      {row.visita_o_tour && (
        <p className="mt-1 text-xs font-semibold">{row.visita_o_tour}</p>
      )}

      {row.changes.length > 0 && (
        <ul className="mt-1.5 flex flex-col gap-0.5">
          {row.changes.map((c) => (
            <li key={c.field} className="text-xs">
              <span
                className={`font-bold ${
                  c.kind === "update" ? "text-warning" : "text-info"
                }`}
              >
                {c.kind === "update" ? "Cambia" : "Completa"} {c.label}
              </span>
              {c.kind === "update" && (
                <span className="opacity-60"> {short(c.from, 40)} →</span>
              )}{" "}
              <span>{short(c.to, 60)}</span>
            </li>
          ))}
        </ul>
      )}

      {hasBody && (
        <details className="mt-1.5">
          <summary className="text-xs text-primary cursor-pointer select-none">
            Ver encuentro, comidas e itinerario
          </summary>
          <div className="mt-1 rounded-xl bg-neutral-50 border border-neutral-100 p-2 text-xs whitespace-pre-wrap break-words">
            {[
              row.meeting_point,
              row.transporte ? `Transporte: ${row.transporte}` : null,
              row.almuerzo ? `Almuerzo: ${row.almuerzo}` : null,
              row.cena ? `Cena: ${row.cena}` : null,
              row.notes ? `\n${row.notes}` : null,
            ]
              .filter(Boolean)
              .join("\n")}
          </div>
        </details>
      )}

      {detail && <p className="mt-1 text-xs text-warning">{detail}</p>}
    </div>
  );
}

function RejectedItem({
  row,
  onEdit,
}: {
  row: RejectedRow;
  onEdit: () => void;
}) {
  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 bg-error/5`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold text-error">
          {row.city ?? row.service_id ?? "—"}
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
      <p className="mt-1 text-xs text-error">{row.reason}</p>
    </div>
  );
}

// ─── MODAL DE EDICIÓN DE UN DÍA ─────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado.
function EditDayModal({
  item,
  edited,
  onSave,
  onRestore,
  onRemove,
  onClose,
}: {
  item: Item;
  edited: boolean;
  onSave: (t: PdfTour) => void;
  onRestore: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const c = item.cur;
  const [f, setF] = useState({
    service_id: c.service_id ?? "",
    date: c.date && /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : "",
    city: c.city ?? "",
    tour_type: c.tour_type ?? "",
    pax: c.pax == null ? "" : String(c.pax),
    period: c.period,
    meeting_point: c.meeting_point ?? "",
    visita_o_tour: c.visita_o_tour ?? "",
    almuerzo: c.almuerzo ?? "",
    cena: c.cena ?? "",
    transporte: c.transporte ?? "",
    contacto_transporte: c.contacto_transporte ?? "",
    notes: c.notes ?? "",
    guide: c.guide ?? "",
    phone: c.phone ?? "",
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
  // Vacío => null. Los textos largos conservan los saltos de línea.
  const nn = (s: string) => (s.trim() === "" ? null : s.trim());

  const input =
    "input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300";
  const area =
    "textarea textarea-bordered w-full rounded-xl bg-white border-neutral-300 text-sm leading-snug";
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";

  const text = (
    id: string,
    k: keyof typeof f,
    title: string,
    opts?: { mono?: boolean; placeholder?: string; span2?: boolean },
  ) => (
    <div className={opts?.span2 === false ? "" : "col-span-2"}>
      <label htmlFor={id} className={label}>
        {title}
      </label>
      <input
        id={id}
        value={f[k]}
        onChange={(e) => set(k)(e.target.value)}
        className={`${input} ${opts?.mono ? "font-mono" : ""}`}
        placeholder={opts?.placeholder}
      />
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[110] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-edit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-neutral-900 w-full h-dvh sm:h-auto sm:max-h-[92vh] sm:max-w-lg flex flex-col overflow-hidden rounded-none sm:rounded-3xl sm:shadow-2xl">
        <div
          className={`flex items-center gap-3 ${PX} py-3 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3`}
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
            <Pencil size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="pdf-edit-title" className="text-base font-bold">
              Editar día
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
            {text("d-id", "service_id", "ID", {
              mono: true,
              placeholder: "Vacío: se genera uno",
            })}

            <div>
              <label htmlFor="d-date" className={label}>
                Fecha
              </label>
              <input
                id="d-date"
                type="date"
                value={f.date}
                onChange={(e) => set("date")(e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="d-pax" className={label}>
                Pax
              </label>
              <input
                id="d-pax"
                type="number"
                min={0}
                inputMode="numeric"
                value={f.pax}
                onChange={(e) => set("pax")(e.target.value)}
                className={input}
              />
            </div>

            {text("d-city", "city", "Ciudad", { span2: false })}
            {text("d-type", "tour_type", "Tipo de tour", { span2: false })}

            <div className="col-span-2">
              <span className={label}>Franja horaria</span>
              <div className="grid grid-cols-4 gap-1.5">
                {PERIODS.map((p) => (
                  <label
                    key={p.value}
                    className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-xl border px-1 text-center leading-tight transition ${
                      f.period === p.value
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="pdf-period"
                      className="hidden"
                      checked={f.period === p.value}
                      onChange={() => setF((x) => ({ ...x, period: p.value }))}
                    />
                    <span className="text-xs font-bold">{p.label}</span>
                    <span className="text-[10px] opacity-60">{p.hint}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <label htmlFor="d-meet" className={label}>
                Hora y punto de encuentro
              </label>
              <textarea
                id="d-meet"
                rows={2}
                value={f.meeting_point}
                onChange={(e) => set("meeting_point")(e.target.value)}
                className={area}
              />
            </div>

            {text("d-visit", "visita_o_tour", "Visita o tour")}
            {text("d-lunch", "almuerzo", "Almuerzo", { span2: false })}
            {text("d-dinner", "cena", "Cena", { span2: false })}
            {text("d-transp", "transporte", "Transporte", { span2: false })}
            {text("d-ctransp", "contacto_transporte", "Contacto transporte", {
              span2: false,
            })}

            <div className="col-span-2">
              <label htmlFor="d-notes" className={label}>
                Notas / itinerario
              </label>
              <textarea
                id="d-notes"
                rows={8}
                value={f.notes}
                onChange={(e) => set("notes")(e.target.value)}
                className={area}
              />
            </div>

            {text("d-guide", "guide", "Guía acompañante o cliente", {
              span2: false,
            })}
            <div>
              <label htmlFor="d-phone" className={label}>
                Teléfono
              </label>
              <input
                id="d-phone"
                inputMode="tel"
                value={f.phone}
                onChange={(e) => set("phone")(e.target.value)}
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
                service_id: nn(f.service_id),
                date: nn(f.date),
                city: nn(f.city),
                tour_type: nn(f.tour_type),
                pax:
                  f.pax.trim() === "" ? null : Math.max(0, Number(f.pax) || 0),
                period: f.period,
                meeting_point: nn(f.meeting_point),
                visita_o_tour: nn(f.visita_o_tour),
                almuerzo: nn(f.almuerzo),
                cena: nn(f.cena),
                transporte: nn(f.transporte),
                contacto_transporte: nn(f.contacto_transporte),
                notes: nn(f.notes),
                guide: nn(f.guide),
                phone: nn(f.phone),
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
export default function AddTourPdfModal({ onClose }: AddTourPdfModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reqRef = useRef(0); // descarta respuestas de vistas previas antiguas

  const [step, setStep] = useState<Step>("pick");
  const [file, setFile] = useState<{
    name: string;
    mime: string;
    size: number;
    base64: string;
    imageUrl: string | null;
  } | null>(null);
  const [read, setRead] = useState<ReadResult | null>(null);
  const [fileCode, setFileCode] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmResult, setConfirmResult] = useState<ConfirmResult | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  // Agenda de Bruselas por defecto; Brujas es una opción.
  const [settings, setSettings] = useState<Settings>({
    operator: DEFAULT_OPERATOR,
    sheet: "bruselas",
    language: DEFAULT_LANGUAGE,
  });

  const busy = step === "reading" || step === "checking" || step === "saving";
  const inPreview = step === "preview" || step === "saving";

  async function handleFile(f: File | null) {
    if (!f) return;
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      setErrorMsg(`El archivo supera los ${MAX_FILE_MB} MB.`);
      return;
    }
    const mime =
      f.type ||
      (f.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
    if (
      !["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(
        mime,
      )
    ) {
      setErrorMsg("Formato no admitido. Usa PDF, PNG, JPG o WEBP.");
      return;
    }
    try {
      const base64 = await fileToBase64(f);
      setFile({
        name: f.name,
        mime,
        size: f.size,
        base64,
        imageUrl: mime.startsWith("image/")
          ? `data:${mime};base64,${base64}`
          : null,
      });
      setRead(null);
      setItems([]);
      setPreview(null);
      setFileCode("");
      setErrorMsg(null);
      setStep("ready");
    } catch (err) {
      setErrorMsg(errText(err, "No pude leer el archivo."));
    }
  }

  function reset() {
    reqRef.current++;
    setFile(null);
    setRead(null);
    setItems([]);
    setPreview(null);
    setFileCode("");
    setErrorMsg(null);
    setEditingIndex(null);
    setRefreshing(false);
    setStep("pick");
  }

  const toPayload = (list: Item[]) => list.map((i) => i.cur);

  // Vuelve a pedir la vista previa con los tours ya editados: la edge
  // recalcula IDs, estados y cambios, así que no se duplica su lógica aquí.
  async function refresh(next: Item[], s: Settings = settings) {
    const id = ++reqRef.current;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const p = await callEdge<Preview>({
        action: "preview",
        tours: toPayload(next),
        settings: s,
      });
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
    if (!file) return;
    setErrorMsg(null);
    try {
      setStep("reading");
      const r = await callEdge<ReadResult>({
        action: "read",
        file_base64: file.base64,
        mime_type: file.mime,
      });
      setRead(r);
      setFileCode(r.file_code ?? "");
      const list = r.tours.map((t) => ({ cur: t, orig: t }));
      setItems(list);

      setStep("checking");
      setPreview(
        await callEdge<Preview>({
          action: "preview",
          tours: r.tours,
          settings,
        }),
      );
      setStep("preview");
    } catch (err) {
      setErrorMsg(errText(err, "Error leyendo el documento."));
      setStep("error");
    }
  }

  async function handleConfirm() {
    setStep("saving");
    setErrorMsg(null);
    try {
      setConfirmResult(
        await callEdge<ConfirmResult>({
          action: "confirm",
          tours: toPayload(items),
          settings,
        }),
      );
      setStep("done");
      // El calendario se refresca solo por Realtime (useSupabaseEvents).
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
  const saveEdit = (i: number, cur: PdfTour) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur } : it)));
  const restoreEdit = (i: number) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur: it.orig } : it)));
  const removeRow = (i: number) => updateItems(items.filter((_, k) => k !== i));

  // Por si la IA se dejó un día: se añade uno vacío y se abre para rellenarlo.
  function addDay() {
    const t = blankTour();
    setItems((cur) => [...cur, { cur: t, orig: t }]);
    setEditingIndex(items.length);
  }

  // Si la IA leyó mal el expediente, se corrige aquí y se reescriben los IDs
  // (código + S1, S2… en orden de fecha).
  function applyFileCode() {
    const code = fileCode.trim().replace(/\s+/g, "");
    if (!code) return;
    const order = items
      .map((it, i) => ({ i, d: it.cur.date ?? "9999" }))
      .sort((a, b) => a.d.localeCompare(b.d) || a.i - b.i);
    const rank = new Map(order.map((o, n) => [o.i, n + 1]));
    updateItems(
      items.map((it, i) => ({
        ...it,
        cur: { ...it.cur, service_id: `${code}S${rank.get(i)}` },
      })),
    );
  }

  // ── Derivados ──
  const newLeaderNames = useMemo(
    () => new Set((preview?.newLeaders ?? []).map((n) => n.toLowerCase())),
    [preview],
  );

  const groups = useMemo(() => {
    const map = new Map<string, PreviewRow[]>();
    for (const r of preview?.rows ?? []) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [preview]);

  const count = preview?.rows.length ?? 0;
  const writes =
    (preview?.summary.toInsert ?? 0) +
    (preview?.summary.toUpdate ?? 0) +
    (preview?.summary.toFill ?? 0);
  const editedCount = items.filter(isEdited).length;
  const canConfirm = inPreview && writes > 0 && !refreshing;

  const title =
    step === "done"
      ? "Tours guardados"
      : inPreview && preview
        ? `Se han leído ${items.length} día${items.length !== 1 ? "s" : ""}`
        : "Añadir tour desde PDF";

  const showFile =
    file &&
    (step === "ready" ||
      step === "reading" ||
      step === "checking" ||
      step === "error");

  const editingItem = editingIndex !== null ? items[editingIndex] : undefined;

  return (
    <>
      <div
        className="fixed inset-0 z-[100] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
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
              <FileText size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold leading-tight">{title}</h2>
              {step === "pick" && (
                <p className="text-xs text-neutral-500 mt-0.5">
                  Sube el PDF del correo (o una captura). Todo se puede editar
                  antes de guardar.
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

            {/* Elegir archivo */}
            {step === "pick" && (
              <div className={`${PX} py-3 sm:py-5`}>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="w-full min-h-64 border-2 border-dashed border-neutral-200 rounded-3xl flex flex-col items-center justify-center gap-3 hover:border-primary/50 hover:bg-neutral-50 transition-colors"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center">
                    <FileText size={22} className="text-neutral-500" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold">Seleccionar PDF</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      PDF, PNG, JPG o WEBP · máx. {MAX_FILE_MB} MB
                    </p>
                  </div>
                  <span className="btn btn-sm btn-outline gap-2">
                    <Upload size={15} />
                    Elegir archivo
                  </span>
                </button>
              </div>
            )}

            {/* Archivo elegido / leyendo */}
            {showFile && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                {file.imageUrl ? (
                  <div className="rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-50">
                    <img
                      src={file.imageUrl}
                      alt="Documento seleccionado"
                      className="w-full max-h-[40vh] object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-3">
                    <FileText size={22} className="text-neutral-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {file.name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {(file.size / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                )}

                <SettingsCard
                  settings={settings}
                  disabled={busy}
                  onChange={setSettings}
                  onCommit={() => {}}
                />

                <div className="flex items-center gap-2 rounded-2xl bg-primary/10 text-primary px-3 py-3 text-xs">
                  {busy ? (
                    <Loader2 size={16} className="shrink-0 animate-spin" />
                  ) : (
                    <Sparkles size={16} className="shrink-0" />
                  )}
                  <span>
                    {step === "reading"
                      ? "Leyendo el documento con IA..."
                      : step === "checking"
                        ? "Comprobando los tours..."
                        : "La IA lee un tour por día. Después podrás editar cualquier campo."}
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
                  <SettingsCard
                    settings={settings}
                    disabled={busy || refreshing}
                    onChange={setSettings}
                    onCommit={(s) => void refresh(items, s)}
                  />

                  <div className="flex items-end gap-2">
                    <div className="flex-1 min-w-0">
                      <label
                        htmlFor="pdf-code"
                        className="text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block"
                      >
                        Código de expediente
                      </label>
                      <input
                        id="pdf-code"
                        value={fileCode}
                        onChange={(e) => setFileCode(e.target.value)}
                        placeholder="Sin código: se generan IDs TM-…"
                        className="input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300 font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={applyFileCode}
                      disabled={!fileCode.trim() || refreshing}
                      className="btn btn-outline btn-sm"
                    >
                      Aplicar a los IDs
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["Nuevos", preview.summary.toInsert, "badge-success"],
                        [
                          "A actualizar",
                          preview.summary.toUpdate,
                          "badge-warning",
                        ],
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
                      {editedCount} día{editedCount === 1 ? "" : "s"} editado
                      {editedCount === 1 ? "" : "s"} a mano.
                    </p>
                  )}

                  {(preview.newOperator || preview.newLeaders.length > 0) && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 flex flex-col gap-0.5">
                      <span className="font-bold">
                        Se crearán al confirmar:
                      </span>
                      {preview.newOperator && (
                        <span>Operador nuevo: {settings.operator}</span>
                      )}
                      {preview.newLeaders.map((n) => (
                        <span key={n}>Tour leader nuevo: {n}</span>
                      ))}
                    </div>
                  )}

                  {preview.summary.generatedIds > 0 && (
                    <p className="text-xs text-neutral-500">
                      {preview.summary.generatedIds} con ID generado.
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
                      <DayRow
                        key={r.index}
                        row={r}
                        edited={!!items[r.index] && isEdited(items[r.index])}
                        newLeader={
                          !!r.leaderName &&
                          newLeaderNames.has(r.leaderName.toLowerCase())
                        }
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
                      <RejectedItem
                        key={`rej-${r.index}`}
                        row={r}
                        onEdit={() => setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                )}

                <div className={`${PX} py-3`}>
                  <button
                    type="button"
                    onClick={addDay}
                    className="btn btn-ghost btn-sm gap-1"
                  >
                    <Plus size={14} /> Añadir un día que falte
                  </button>
                </div>
              </div>
            )}

            {/* Hecho */}
            {step === "done" && confirmResult && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <div className="flex items-center gap-2 text-success bg-success/10 rounded-2xl px-3 py-2 text-sm">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>
                    {confirmResult.inserted} nuevo
                    {confirmResult.inserted !== 1 ? "s" : ""}
                    {confirmResult.updated > 0 &&
                      ` · ${confirmResult.updated} actualizado${
                        confirmResult.updated !== 1 ? "s" : ""
                      }`}
                    {confirmResult.filled > 0 &&
                      ` · ${confirmResult.filled} completado${
                        confirmResult.filled !== 1 ? "s" : ""
                      }`}
                    {confirmResult.unchanged > 0 &&
                      ` · ${confirmResult.unchanged} sin cambios`}
                    .
                  </span>
                </div>

                {confirmResult.errors.length > 0 && (
                  <div className="text-xs text-error bg-error/10 rounded-2xl px-3 py-2 space-y-1">
                    <p className="font-semibold">Hubo errores al guardar:</p>
                    {confirmResult.errors.map((e, i) => (
                      <p key={i} className="break-words">
                        {e}
                      </p>
                    ))}
                  </div>
                )}

                {confirmResult.sheet.skipped ? (
                  <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                    Los tours se guardaron, pero no se añadieron al Sheet
                    (SHEET_CREATE_ROWS desactivado).
                  </div>
                ) : !confirmResult.sheet.ok ? (
                  <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2 space-y-1">
                    <p>
                      Los tours se guardaron, pero no se pudieron añadir todos
                      al Sheet
                      {confirmResult.sheet.error
                        ? `: ${confirmResult.sheet.error}`
                        : "."}
                    </p>
                    {confirmResult.sheet.failed.map((f) => (
                      <p key={f.serviceId} className="font-mono break-all">
                        {f.serviceId}: {f.reason}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500">
                    Añadidos al Sheet: {confirmResult.sheet.created} nuevos
                    {confirmResult.sheet.existed > 0 &&
                      ` · ${confirmResult.sheet.existed} ya estaban`}
                    .
                  </p>
                )}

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
              accept="application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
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
                    Cambiar archivo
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
        <EditDayModal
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
