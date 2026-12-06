import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";

interface UploadTourDocumentModalProps {
  onClose: () => void;
}

// ─── TIPOS (lo que devuelve la edge import-tour-document) ───────────────────
// Una fila leída del Excel, editable. `grupo: null` = "Sin ID" (la edge genera
// el ID a partir de fecha, operador y tour leader).
// `operator` y `source_leader` los pone la edge según el formato del documento;
// la interfaz solo los conserva y los devuelve tal cual.
interface RowInput {
  grupo: string | null;
  date: string; // YYYY-MM-DD
  start_time: string | null; // "HH:MM" o "HH:MM:SS"
  pax: number | null;
  phone: string | null;
  leader: string | null;
  operator?: string | null;
  source_leader?: string | null;
}

interface PlanRowPreview {
  index: number; // posición en la lista de filas enviada
  service_id: string;
  generated: boolean;
  date: string;
  start_time: string | null;
  timePeriod: "AM" | "PM" | "NT";
  pax: number | null;
  tour_leader_phone: string | null;
  operatorName: string | null;
  leaderName: string | null;
  providerName: string;
  action: "insert" | "fill" | "unchanged";
  note: string | null;
}

interface NewLeader {
  name: string;
  phone: string | null;
  rows: number[];
  similar: string[];
}

interface BlockedMonth {
  month: string;
  message: string;
}

interface SheetResult {
  error?: string;
  rowCount: number;
  rows: RowInput[]; // solo viene en la primera lectura del archivo
  sample: PlanRowPreview[];
  summary: { toInsert: number; toFill: number; unchanged: number };
  blockedMonths: BlockedMonth[];
  newLeaders: NewLeader[];
  skipped: { row: number; reason: string }[];
  missingColumns: string[];
  format?: "eme" | "bespoke"; // solo viene en la primera lectura del archivo
}

type Item = { cur: RowInput; orig: RowInput };
type SheetState = { items: Item[]; result: SheetResult };

type Step = "pick" | "loading" | "preview" | "confirming" | "done" | "error";

// Agenda (Sheet) a la que van los tours nuevos. Por defecto, Brujas.
type Agenda = "brujas" | "bruselas";
const AGENDAS: { key: Agenda; label: string }[] = [
  { key: "brujas", label: "Brujas" },
  { key: "bruselas", label: "Bruselas" },
];

interface ConfirmSummary {
  inserted: number;
  filled: number;
  unchanged: number;
  warnings: string[];
  unmatchedOperators: string[];
  sheetError: string | null;
}

const ACTION_BADGE = {
  insert: ["badge-success", "Nuevo"],
  fill: ["badge-info", "Completa datos"],
  unchanged: ["badge-ghost", "Ya existe"],
} as const;

// Márgenes laterales mínimos en móvil.
const PX = "px-1.5 sm:px-5";

// ─── UTILIDADES ─────────────────────────────────────────────────────────────
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // "data:...;base64,XXXX" -> solo la parte de después de la coma
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// supabase-js solo dice "non-2xx"; el mensaje útil viaja en el cuerpo.
async function readError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const body = await ctx.json();
      if (body?.error) return String(body.error);
    } catch {
      // cuerpo no JSON
    }
  }
  return error instanceof Error ? error.message : "Error inesperado";
}

async function callFn<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(
    "import-tour-document",
    { body },
  );
  if (error) throw new Error(await readError(error));
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

const errText = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

const isEdited = (it: Item) =>
  (it.cur.grupo ?? null) !== (it.orig.grupo ?? null) ||
  it.cur.date !== it.orig.date ||
  hhmm(it.cur.start_time) !== hhmm(it.orig.start_time) ||
  (it.cur.pax ?? null) !== (it.orig.pax ?? null) ||
  (it.cur.phone ?? null) !== (it.orig.phone ?? null) ||
  (it.cur.leader ?? null) !== (it.orig.leader ?? null);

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

// ─── SELECTOR DE AGENDA ─────────────────────────────────────────────────────
function AgendaPicker({
  value,
  onChange,
  disabled,
}: {
  value: Agenda;
  onChange: (a: Agenda) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-neutral-500 shrink-0">Agenda:</span>
      <div
        className="join flex-1 sm:flex-none"
        role="radiogroup"
        aria-label="Agenda de destino"
      >
        {AGENDAS.map((a) => (
          <button
            key={a.key}
            type="button"
            role="radio"
            aria-checked={value === a.key}
            disabled={disabled}
            onClick={() => onChange(a.key)}
            className={`join-item btn btn-sm flex-1 sm:flex-none sm:min-w-28 ${
              value === a.key ? "btn-primary" : "btn-outline"
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── TARJETA DE UN TOUR ─────────────────────────────────────────────────────
function TourCard({
  row,
  edited,
  newLeader,
  onEdit,
}: {
  row: PlanRowPreview;
  edited: boolean;
  newLeader: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];

  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 last:border-none ${
        row.action === "unchanged" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold font-mono break-all">
          {row.service_id}
        </span>
        {row.generated && (
          <span className="text-[10px] opacity-50">(generado)</span>
        )}
        {row.operatorName ? (
          <span className="text-xs opacity-60">· {row.operatorName}</span>
        ) : (
          <span className="text-xs text-warning">· Sin operador</span>
        )}
        {row.start_time && (
          <span className="text-xs opacity-60">
            {hhmm(row.start_time)}
            {row.timePeriod !== "NT" ? ` ${row.timePeriod}` : ""}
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
            aria-label={`Editar ${row.service_id}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>{row.pax != null ? `${row.pax} pax` : "pax sin indicar"}</span>
        <span>
          {row.leaderName ? `TL: ${row.leaderName}` : "TL sin indicar"}
          {newLeader && (
            <span className="badge badge-xs ml-1 border-emerald-300 bg-emerald-50 text-emerald-700">
              Guía nuevo
            </span>
          )}
        </span>
        <span>{row.tour_leader_phone ?? "sin teléfono"}</span>
      </div>

      {row.note && <p className="mt-1 text-xs text-warning">{row.note}</p>}
    </div>
  );
}

// ─── MODAL DE EDICIÓN DE UN TOUR ────────────────────────────────────────────
// Móvil: pantalla completa. Portátil: modal centrado.
function EditRowModal({
  item,
  edited,
  onSave,
  onRestore,
  onRemove,
  onClose,
}: {
  item: Item;
  edited: boolean;
  onSave: (r: RowInput) => void;
  onRestore: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const c = item.cur;
  const [f, setF] = useState({
    grupo: c.grupo ?? "",
    date: c.date ?? "",
    start_time: hhmm(c.start_time) ?? "",
    pax: c.pax != null ? String(c.pax) : "",
    phone: c.phone ?? "",
    leader: c.leader ?? "",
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
  const nn = (s: string) => (s.trim() === "" ? null : s.trim());

  function handleSave() {
    if (!f.date) return setErr("La fecha es obligatoria.");
    const paxStr = f.pax.trim();
    const pax = paxStr === "" ? null : Number(paxStr);
    if (pax !== null && (!Number.isInteger(pax) || pax < 0 || pax > 999)) {
      return setErr("Los pax tienen que ser un número entero.");
    }
    // ...c conserva operator y source_leader (los pone la edge, no se editan aquí)
    onSave({
      ...c,
      grupo: nn(f.grupo),
      date: f.date,
      start_time: nn(f.start_time),
      pax,
      phone: nn(f.phone),
      leader: nn(f.leader),
    });
  }

  const input =
    "input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300";
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-black/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-edit-title"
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
            <h2 id="doc-edit-title" className="text-base font-bold">
              Editar tour
            </h2>
            <p className="text-[11px] text-neutral-500 font-mono truncate">
              {item.orig.grupo ?? "Sin ID"}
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
          {err && (
            <div className="alert alert-error text-sm py-2 mb-3">
              <AlertTriangle size={16} />
              <span>{err}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:gap-x-3">
            <div className="col-span-2">
              <label htmlFor="d-grupo" className={label}>
                Grupo / ID
              </label>
              <input
                id="d-grupo"
                value={f.grupo}
                onChange={(e) => set("grupo")(e.target.value)}
                className={`${input} font-mono`}
                placeholder="Vacío: Sin ID (se genera uno)"
              />
            </div>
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
              <label htmlFor="d-time" className={label}>
                Hora
              </label>
              <input
                id="d-time"
                type="time"
                value={f.start_time}
                onChange={(e) => set("start_time")(e.target.value)}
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
                inputMode="numeric"
                min={0}
                value={f.pax}
                onChange={(e) => set("pax")(e.target.value)}
                className={input}
              />
            </div>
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
            <div className="col-span-2">
              <label htmlFor="d-leader" className={label}>
                Tour leader
              </label>
              <input
                id="d-leader"
                value={f.leader}
                onChange={(e) => set("leader")(e.target.value)}
                className={input}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-neutral-500">
            {c.operator
              ? `El operador (${c.operator}) lo fija el formato del documento. `
              : "El operador se deduce del ID. "}
            Si dejas el ID vacío, se genera uno a partir de la fecha y el tour
            leader.
          </p>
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
          <button onClick={handleSave} className="btn btn-primary btn-sm">
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────
export default function UploadTourDocumentModal({
  onClose,
}: UploadTourDocumentModalProps) {
  const reqRef = useRef<Record<string, number>>({}); // descarta respuestas viejas
  const pendingRef = useRef(0); // peticiones de vista previa en curso

  const [step, setStep] = useState<Step>("pick");
  const [file, setFile] = useState<File | null>(null);
  const [agenda, setAgenda] = useState<Agenda>("brujas");
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [sheets, setSheets] = useState<Record<string, SheetState>>({});
  const [selectedSheet, setSelectedSheet] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [confirmSummary, setConfirmSummary] = useState<ConfirmSummary | null>(
    null,
  );

  const current = sheets[selectedSheet];
  const items = current?.items ?? [];
  const result = current?.result;

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    if (!f) return;

    setStep("loading");
    setErrorMsg(null);
    try {
      const b64 = await fileToBase64(f);
      const data = await callFn<{
        sheetNames?: string[];
        results?: Record<string, SheetResult>;
      }>({ action: "preview", fileBase64: b64, agenda });

      const names = data.sheetNames ?? [];
      const next: Record<string, SheetState> = {};
      for (const name of names) {
        const r = data.results?.[name];
        if (!r) continue;
        const rows = r.rows ?? [];
        next[name] = {
          items: rows.map((row) => ({ cur: row, orig: row })),
          result: {
            ...r,
            rows,
            sample: r.sample ?? [],
            blockedMonths: r.blockedMonths ?? [],
            newLeaders: r.newLeaders ?? [],
            skipped: r.skipped ?? [],
            missingColumns: r.missingColumns ?? [],
          },
        };
      }
      setSheetNames(names);
      setSheets(next);
      setSelectedSheet(names[0] ?? "");
      setStep("preview");
    } catch (err) {
      setErrorMsg(errText(err, "Error leyendo el archivo."));
      setStep("error");
    }
  }

  // Vuelve a pedir la vista previa con las filas ya editadas: la edge recalcula
  // IDs, estados y avisos, así que no hay que duplicar su lógica aquí.
  // `ag` permite recalcular con una agenda recién elegida (el estado aún no
  // se ha actualizado en ese momento).
  async function refresh(sheet: string, nextItems: Item[], ag: Agenda = agenda) {
    const id = (reqRef.current[sheet] = (reqRef.current[sheet] ?? 0) + 1);
    pendingRef.current += 1;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const r = await callFn<SheetResult>({
        action: "preview_rows",
        agenda: ag,
        rows: nextItems.map((i) => i.cur),
      });
      if (reqRef.current[sheet] !== id) return;
      setSheets((prev) => ({
        ...prev,
        [sheet]: {
          items: prev[sheet]?.items ?? nextItems,
          result: {
            ...r,
            rows: prev[sheet]?.result.rows ?? [],
            sample: r.sample ?? [],
            blockedMonths: r.blockedMonths ?? [],
            newLeaders: r.newLeaders ?? [],
            skipped: prev[sheet]?.result.skipped ?? [],
            missingColumns: prev[sheet]?.result.missingColumns ?? [],
            format: prev[sheet]?.result.format,
          },
        },
      }));
    } catch (err) {
      if (reqRef.current[sheet] === id) {
        setErrorMsg(errText(err, "Error actualizando la vista previa."));
      }
    } finally {
      pendingRef.current -= 1;
      if (pendingRef.current <= 0) {
        pendingRef.current = 0;
        setRefreshing(false);
      }
    }
  }

  // Cambiar de agenda en la vista previa: cambian las pestañas que existen y
  // a qué Sheet va cada tour, así que se recalculan todas las hojas.
  function changeAgenda(next: Agenda) {
    if (next === agenda) return;
    setAgenda(next);
    setEditingIndex(null);
    if (step !== "preview") return;
    for (const name of sheetNames) {
      const s = sheets[name];
      if (s && s.items.length) void refresh(name, s.items, next);
    }
  }

  function updateItems(next: Item[]) {
    setSheets((prev) => ({
      ...prev,
      [selectedSheet]: { ...prev[selectedSheet], items: next },
    }));
    setEditingIndex(null);
    void refresh(selectedSheet, next);
  }
  const saveEdit = (i: number, cur: RowInput) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur } : it)));
  const restoreEdit = (i: number) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur: it.orig } : it)));
  const removeRow = (i: number) => updateItems(items.filter((_, k) => k !== i));

  // "Usar «Kali»": cambia el tour leader de todas las filas afectadas.
  function useSimilar(leader: NewLeader, name: string) {
    const rows = new Set(leader.rows);
    updateItems(
      items.map((it, k) =>
        rows.has(k) ? { ...it, cur: { ...it.cur, leader: name } } : it,
      ),
    );
  }

  async function addLeaders(list: NewLeader[]) {
    setAdding(true);
    setErrorMsg(null);
    try {
      await callFn({
        action: "add_leaders",
        leaders: list.map((l) => ({ name: l.name, phone: l.phone })),
      });
      await refresh(selectedSheet, items);
    } catch (err) {
      setErrorMsg(errText(err, "No pude añadir el tour leader."));
    } finally {
      setAdding(false);
    }
  }

  async function handleConfirm() {
    if (!current) return;
    setStep("confirming");
    setErrorMsg(null);
    try {
      const data = await callFn<{
        inserted: number;
        filled: number;
        unchanged: number;
        warnings?: string[];
        unmatchedOperators?: string[];
        errors?: string[];
        sheet?: { error?: string | null };
      }>({ action: "confirm", agenda, rows: items.map((i) => i.cur) });
      if (data.errors?.length) throw new Error(data.errors.join(" | "));

      setConfirmSummary({
        inserted: data.inserted ?? 0,
        filled: data.filled ?? 0,
        unchanged: data.unchanged ?? 0,
        warnings: data.warnings ?? [],
        unmatchedOperators: data.unmatchedOperators ?? [],
        sheetError: data.sheet?.error ?? null,
      });
      setStep("done");
      // No hace falta refrescar el calendario a mano: la suscripción Realtime
      // que ya tiene useSupabaseEvents recoge los tours nuevos sola.
    } catch (err) {
      setErrorMsg(errText(err, "Error guardando los tours."));
      setStep("error");
    }
  }

  // ── Derivados ──
  const pendingLeaders = result?.newLeaders ?? [];
  const newLeaderRows = useMemo(
    () => new Set(pendingLeaders.flatMap((l) => l.rows)),
    [pendingLeaders],
  );
  const groups = useMemo(() => {
    const map = new Map<string, PlanRowPreview[]>();
    for (const r of result?.sample ?? []) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [result]);

  const count = result?.sample.length ?? 0;
  const editedCount = items.filter(isEdited).length;
  const canConfirm =
    step === "preview" &&
    !!result &&
    !result.error &&
    count > 0 &&
    !refreshing &&
    !adding &&
    pendingLeaders.length === 0;

  const editingItem = editingIndex !== null ? items[editingIndex] : undefined;
  const busy = step === "loading" || step === "confirming";
  const wide = step === "preview";

  const title =
    step === "preview" && result && !result.error
      ? `Se han cargado ${count} tour${count !== 1 ? "s" : ""}`
      : step === "done"
        ? "Tours guardados"
        : "Cargar documento";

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
            wide ? "sm:max-w-3xl" : "sm:max-w-xl",
          ].join(" ")}
        >
          {/* Cabecera */}
          <div
            className={`flex items-center gap-3 ${PX} py-3 sm:py-4 border-b border-neutral-100 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4`}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
              <FileSpreadsheet size={17} />
            </div>
            <h2 className="flex-1 min-w-0 text-base font-bold leading-tight">
              {title}
            </h2>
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
            {errorMsg && step === "preview" && (
              <div
                className={`flex items-center gap-2 text-sm text-error bg-error/10 ${PX} py-2.5`}
              >
                <AlertTriangle size={15} className="shrink-0" />
                <span className="break-words">{errorMsg}</span>
              </div>
            )}

            {/* Paso 1: elegir archivo */}
            {(step === "pick" || step === "loading") && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <p className="text-xs text-neutral-500">
                  Sube el Excel de Bespoke (GRUPO / TTL PAX / TOUR LEADER / TEL.
                  / BRUJAS / HR) o el de EME Travel (Fecha Brujas / Circuito /
                  Guía / Pasajeros circuito): el formato se detecta solo. Verás
                  una vista previa y podrás editar cada tour antes de que se
                  guarde nada. Las filas con Tour Leader "Cancelado" se
                  descartan automáticamente.
                </p>
                <AgendaPicker
                  value={agenda}
                  onChange={changeAgenda}
                  disabled={step === "loading"}
                />
                <label className="border-2 border-dashed border-neutral-200 rounded-3xl p-8 min-h-56 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-primary/50 hover:bg-neutral-50 transition-colors">
                  {step === "loading" ? (
                    <span className="loading loading-spinner loading-md text-primary" />
                  ) : (
                    <FileSpreadsheet size={28} className="text-neutral-400" />
                  )}
                  <span className="text-sm font-medium text-neutral-700 text-center break-all">
                    {step === "loading"
                      ? "Leyendo archivo..."
                      : file
                        ? file.name
                        : "Toca para elegir un archivo"}
                  </span>
                  <span className="text-[11px] text-neutral-400">.xlsx</span>
                  <input
                    type="file"
                    accept=".xlsx"
                    className="hidden"
                    disabled={step === "loading"}
                    onChange={handleFileChange}
                  />
                </label>
              </div>
            )}

            {/* Paso 2: vista previa */}
            {step === "preview" && (
              <div className="flex flex-col">
                <div
                  className={`${PX} py-3 border-b border-neutral-100 flex flex-col gap-2`}
                >
                  <AgendaPicker
                    value={agenda}
                    onChange={changeAgenda}
                    disabled={refreshing || adding}
                  />

                  {sheetNames.length > 1 && (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-neutral-500 shrink-0">
                        Hoja:
                      </span>
                      <select
                        value={selectedSheet}
                        onChange={(e) => {
                          setSelectedSheet(e.target.value);
                          setEditingIndex(null);
                        }}
                        className="select select-bordered select-sm flex-1 rounded-xl bg-white border-neutral-300"
                      >
                        {sheetNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                            {sheets[name]?.result.rowCount != null
                              ? ` (${sheets[name].result.rowCount} tours)`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {result?.error && (
                    <div className="flex items-center gap-2 text-sm text-error bg-error/10 rounded-2xl px-3 py-2">
                      <AlertTriangle size={15} className="shrink-0" />
                      {result.error}
                    </div>
                  )}

                  {result && !result.error && (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {result.format === "eme" && (
                          <span className="badge badge-outline gap-1">
                            Formato EME Travel
                          </span>
                        )}
                        {(
                          [
                            [
                              "Nuevos",
                              result.summary.toInsert,
                              "badge-success",
                            ],
                            [
                              "A completar",
                              result.summary.toFill,
                              "badge-info",
                            ],
                            [
                              "Ya existen",
                              result.summary.unchanged,
                              "badge-ghost",
                            ],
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
                          {editedCount} tour{editedCount === 1 ? "" : "s"}{" "}
                          editado{editedCount === 1 ? "" : "s"} a mano.
                        </p>
                      )}

                      {/* Nuevo en la BD (verde) */}
                      {pendingLeaders.length > 0 && (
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
                              key={l.name}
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
                          <p className="text-xs text-emerald-800">
                            Añade los tour leaders nuevos (o corrígelos) para
                            poder confirmar.
                          </p>
                        </div>
                      )}

                      {/* Avisos (amarillo) */}
                      {result.blockedMonths.map((b) => (
                        <div
                          key={b.month}
                          className="flex items-start gap-2 text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2"
                        >
                          <AlertTriangle
                            size={14}
                            className="shrink-0 mt-0.5"
                          />
                          <span>{b.message}</span>
                        </div>
                      ))}
                      {result.missingColumns.length > 0 && (
                        <div className="flex items-start gap-2 text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                          <AlertTriangle
                            size={14}
                            className="shrink-0 mt-0.5"
                          />
                          <span>
                            Columnas no encontradas:{" "}
                            {result.missingColumns.join(", ")}
                          </span>
                        </div>
                      )}
                      {result.skipped.length > 0 && (
                        <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2 max-h-24 overflow-y-auto">
                          {result.skipped.length} fila
                          {result.skipped.length !== 1 ? "s" : ""} omitida
                          {result.skipped.length !== 1 ? "s" : ""}:{" "}
                          {result.skipped
                            .map((s) => `fila ${s.row} (${s.reason})`)
                            .join(" · ")}
                        </div>
                      )}
                    </>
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
                      <TourCard
                        key={r.index}
                        row={r}
                        edited={!!items[r.index] && isEdited(items[r.index])}
                        newLeader={newLeaderRows.has(r.index)}
                        onEdit={() => setEditingIndex(r.index)}
                      />
                    ))}
                  </section>
                ))}
              </div>
            )}

            {/* Paso 3: confirmando */}
            {step === "confirming" && (
              <div className="flex flex-col items-center gap-3 py-12">
                <span className="loading loading-spinner loading-md text-primary" />
                <span className="text-sm text-neutral-500">
                  Guardando tours...
                </span>
              </div>
            )}

            {/* Paso 4: hecho */}
            {step === "done" && confirmSummary && (
              <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
                <div className="flex items-center gap-2 text-success bg-success/10 rounded-2xl px-3 py-2 text-sm">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>
                    {confirmSummary.inserted} nuevo
                    {confirmSummary.inserted !== 1 ? "s" : ""} guardado
                    {confirmSummary.inserted !== 1 ? "s" : ""}
                    {confirmSummary.filled > 0 &&
                      ` · ${confirmSummary.filled} completado${
                        confirmSummary.filled !== 1 ? "s" : ""
                      }`}
                    {confirmSummary.unchanged > 0 &&
                      ` · ${confirmSummary.unchanged} ya existía${
                        confirmSummary.unchanged !== 1 ? "n" : ""
                      }`}
                    .
                  </span>
                </div>
                {confirmSummary.unmatchedOperators.length > 0 && (
                  <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                    Operadores creados/sin resolver:{" "}
                    {confirmSummary.unmatchedOperators.join(", ")}
                  </div>
                )}
                {confirmSummary.warnings.map((w) => (
                  <div
                    key={w}
                    className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2"
                  >
                    {w}
                  </div>
                ))}
                {confirmSummary.sheetError && (
                  <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                    Los tours están en la app, pero no pude crear sus filas en
                    el Sheet: {confirmSummary.sheetError}
                  </div>
                )}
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
          </div>

          {/* Pie */}
          <div
            className={`grid grid-cols-2 gap-2 sm:gap-3 ${PX} pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 border-t border-neutral-100 shrink-0`}
          >
            {step === "done" ? (
              <button onClick={onClose} className="btn btn-primary col-span-2">
                Cerrar
              </button>
            ) : (
              <>
                <button
                  onClick={onClose}
                  disabled={busy}
                  className="btn btn-outline disabled:opacity-30"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirm}
                  disabled={!canConfirm}
                  className="btn btn-primary disabled:opacity-30 gap-2"
                >
                  <Upload size={15} />
                  Confirmar
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Modal de edición: va después en el DOM y con z mayor, queda encima. */}
      {editingItem && editingIndex !== null && (
        <EditRowModal
          key={`${selectedSheet}-${editingIndex}`}
          item={editingItem}
          edited={isEdited(editingItem)}
          onSave={(r) => saveEdit(editingIndex, r)}
          onRestore={() => restoreEdit(editingIndex)}
          onRemove={() => removeRow(editingIndex)}
          onClose={() => setEditingIndex(null)}
        />
      )}
    </>
  );
}