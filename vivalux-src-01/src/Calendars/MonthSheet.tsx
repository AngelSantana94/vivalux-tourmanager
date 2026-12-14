import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Search,
  Trash2,
  UserMinus,
  X,
} from "lucide-react";
import type { CalendarEvent } from "./CreateEventModal";
import type { UpdateTourFn } from "./Events/EventPage";
import { useAuth } from "../login/AuthContext";
import { eventProviderColor } from "./ProviderColors";
import {
  deleteTours,
  duplicateTour,
  fetchAssignableGuideIds,
  fetchVisibleGuides,
  isTourWithoutGuide,
  normalizePeriod,
  type GuideRef,
  type GuideSlot,
} from "./Services/Supabase.adapter";

// ─────────────────────────────────────────────────────────────────────────────
// Vista "Mes" — hoja de coordinación.
// Equivale a la pestaña "Agenda <Mes>" del Sheet de la coordinadora, pero
// conectada a la BD: cada celda se edita en el sitio y se guarda al instante.
//
//  · Cabeceras fijas: solo se desplaza el cuerpo; la barra horizontal queda
//    siempre pegada abajo.
//  · Casilla por fila (+ Mayús para rangos) → Duplicar / Editar / Borrar con
//    modales propios de la app.
//  · Columna de fecha editable, una por fila, como en el Sheet.
//  · Columnas ocultables (se recuerda la elección); las ocultas se señalan en
//    la cabecera con un aviso para no perderlas de vista.
//
// Solo la coordinadora (isAdmin) edita; el resto la ve en solo lectura.
// ─────────────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Meta = Record<string, any>;
const metaOf = (e: CalendarEvent): Meta => (e.meta ?? {}) as Meta;

interface MonthSheetProps {
  selectedDate: string; // YYYY-MM-DD — el mes visible es el de esta fecha
  events: CalendarEvent[]; // filtrados por ciudad / proveedor / operador
  allEvents: CalendarEvent[]; // sin filtrar: de aquí salen las listas de opciones
  onSelectDate: (date: string) => void;
  onSelectEvent: (id: string) => void;
  onUpdate: UpdateTourFn;
  onAssignGuide: (
    tourId: string,
    guideId: string,
    slot: GuideSlot,
  ) => Promise<void>;
  onUnassignGuide: (tourId: string, slot: GuideSlot) => Promise<void>;
  /**
   * Se llama tras duplicar o borrar (que van directo a la BD) para que el padre
   * recargue los tours. Si tu hook ya escucha cambios en tiempo real, no hace
   * falta pasarlo.
   */
  onChanged?: () => void | Promise<void>;
}

// ─── CONSTANTES ──────────────────────────────────────────────────────────────
const STATUSES = ["Pendiente", "Confirmado", "Finalizado", "Cancelado"];

// Pastilla del estado (sólida, destaca sobre el color de la fila).
const STATUS_STYLE: Record<string, string> = {
  Pendiente: "bg-amber-400 text-amber-950",
  Confirmado: "bg-emerald-600 text-white",
  Finalizado: "bg-sky-600 text-white",
  Cancelado: "bg-rose-600 text-white",
};

// Color de TODA la fila según el estado. Opaco (la columna fija no debe dejar
// ver lo que pasa por debajo) y con texto oscuro fijo para que se lea igual en
// cualquier tema.
const ROW_STYLE: Record<string, string> = {
  Pendiente: "bg-amber-100 group-hover:bg-amber-200",
  Confirmado: "bg-emerald-100 group-hover:bg-emerald-200",
  Finalizado: "bg-sky-100 group-hover:bg-sky-200",
  Cancelado: "bg-rose-100 group-hover:bg-rose-200",
};
const ROW_DEFAULT = "bg-zinc-100 group-hover:bg-zinc-200";

// Texto legible (negro/blanco) sobre el color de un proveedor.
function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum =
    (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#1e293b" : "#ffffff";
}

const STATUS_DOT: Record<string, string> = {
  Pendiente: "bg-amber-400",
  Confirmado: "bg-emerald-500",
  Finalizado: "bg-sky-500",
  Cancelado: "bg-rose-500",
};

// ── Franjas ──
// EXTRA1 y EXTRA2 son colores de reserva: el día que exista una franja nueva
// (p. ej. "EV"), cambia la clave EXTRA1 por su nombre, ponla en PERIOD_ORDER y
// en PERIOD_OPTS, y añádela a TOUR_PERIODS en el adapter. Nada más.
const PERIOD_STYLE: Record<string, string> = {
  FULLDAY: "bg-orange-500 text-white",
  AM: "bg-sky-500 text-white",
  PM: "bg-violet-500 text-white",
  NT: "bg-zinc-500 text-white",
  EXTRA1: "bg-teal-600 text-white",
  EXTRA2: "bg-pink-500 text-white",
};
const PERIOD_FALLBACK = "bg-zinc-400 text-white";
const PERIOD_ORDER: Record<string, number> = {
  FULLDAY: 0,
  AM: 1,
  PM: 2,
  NT: 3,
  EXTRA1: 4,
  EXTRA2: 5,
};
const PERIOD_SHORT: Record<string, string> = { FULLDAY: "FULL" };

const SLOTS: GuideSlot[] = [
  "guide_lead_id",
  "backup_1_id",
  "backup_2_id",
  "backup_3_id",
];
const SLOT_META: Record<GuideSlot, string> = {
  guide_lead_id: "guideLead",
  backup_1_id: "backup1",
  backup_2_id: "backup2",
  backup_3_id: "backup3",
};
const SLOT_LABEL: Record<GuideSlot, string> = {
  guide_lead_id: "Guía Lead",
  backup_1_id: "Back-up 1",
  backup_2_id: "Back-up 2",
  backup_3_id: "Back-up 3",
};

const statusOf = (e: CalendarEvent) =>
  String(metaOf(e).status ?? "Confirmado").trim();

const isBruselas = (e: CalendarEvent) =>
  String(metaOf(e).sheetSource ?? "")
    .trim()
    .toLowerCase() === "bruselas";

const blank = (v: string) => v.trim() || null;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function todayStr() {
  return new Date().toLocaleDateString("sv-SE");
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// "Lun 30/11/2026" (o "Hoy 14/11/2026"), parecido a como se ve en el Sheet.
function fmtDate(dateStr: string, today: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const wd =
    dateStr === today ? "Hoy" : WEEKDAYS[new Date(y, m - 1, d).getDay()];
  return `${wd} ${pad2(d)}/${pad2(m)}/${y}`;
}

function errMsg(err: unknown): string {
  const m = err instanceof Error ? err.message : "No se pudo guardar";
  if (/duplicate key/i.test(m) && /service_id/i.test(m)) {
    return "Ya existe un tour con ese ID de servicio.";
  }
  return m;
}

// ─── COLUMNAS ────────────────────────────────────────────────────────────────
interface Option {
  value: string;
  label: string;
}
interface Ctx {
  providers: Option[];
  operators: Option[];
  leaders: Option[];
  guidesById: Map<string, GuideRef>;
}
type PatchObj = Record<string, unknown>;
type Patch = Parameters<UpdateTourFn>[1];
const asPatch = (p: PatchObj) => p as unknown as Patch;
type Kind = "text" | "number" | "date" | "select" | "guide" | "readonly";

interface Column {
  key: string;
  label: string;
  width: number;
  kind: Kind;
  fixed?: boolean; // siempre visible y pegada a la izquierda
  center?: boolean;
  slot?: GuideSlot;
  required?: boolean; // select sin opción vacía
  multiline?: boolean; // en el modal de edición, ocupa todo el ancho
  value: (e: CalendarEvent) => string;
  options?: (ctx: Ctx) => Option[];
  // null = valor inválido o sin cambios → no se guarda
  toPatch?: (raw: string) => PatchObj | null;
  // Si devuelve false, esa celda no se edita para ese tour
  editable?: (e: CalendarEvent) => boolean;
  render?: (e: CalendarEvent, ctx: Ctx) => ReactNode;
}

const PERIOD_OPTS: Option[] = [
  { value: "FULLDAY", label: "Fullday" },
  { value: "AM", label: "AM" },
  { value: "PM", label: "PM" },
  { value: "NT", label: "NT" },
];
const STATUS_OPTS: Option[] = STATUSES.map((v) => ({ value: v, label: v }));

const Dash = () => <span className="text-slate-400">—</span>;

// Columnas exclusivas de la agenda de Bruselas: solo se editan en esos tours.
const bruCol = (
  key: string,
  label: string,
  width: number,
  metaKey: string,
  field: string,
): Column => ({
  key,
  label,
  width,
  kind: "text",
  editable: isBruselas,
  value: (e) => String(metaOf(e)[metaKey] ?? ""),
  toPatch: (v) => ({ [field]: blank(v) }),
  render: (e) => String(metaOf(e)[metaKey] ?? "") || <Dash />,
});

const COLUMNS: Column[] = [
  {
    key: "date",
    label: "Fecha",
    width: 128,
    kind: "date",
    fixed: true,
    value: (e) => e.date,
    toPatch: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? { date: v } : null),
    render: (e) => {
      const today = todayStr();
      return (
        <span
          className={`tabular-nums ${e.date === today ? "font-bold" : "font-medium"}`}
        >
          {fmtDate(e.date, today)}
        </span>
      );
    },
  },
  {
    key: "tour",
    label: "Tour",
    width: 200,
    kind: "text",
    fixed: true,
    value: (e) => e.tour,
    toPatch: (v) => (v.trim() ? { tour_type: v.trim() } : null),
  },
  {
    key: "serviceId",
    label: "ID servicio",
    width: 130,
    kind: "text",
    value: (e) => String(metaOf(e).serviceId ?? ""),
    toPatch: (v) => (v.trim() ? { service_id: v.trim() } : null),
    render: (e) => (
      <span className="font-mono text-[11.5px] text-slate-500">
        {String(metaOf(e).serviceId ?? "") || <Dash />}
      </span>
    ),
  },
  {
    key: "agenda",
    label: "Agenda",
    width: 92,
    kind: "readonly",
    center: true,
    value: (e) => (isBruselas(e) ? "Bruselas" : "Brujas"),
    render: (e) => (
      <Pill
        className={
          isBruselas(e) ? "bg-rose-300 text-rose-950" : "bg-slate-300 text-slate-800"
        }
      >
        {isBruselas(e) ? "Bruselas" : "Brujas"}
      </Pill>
    ),
  },
  {
    key: "period",
    label: "Franja",
    width: 82,
    kind: "select",
    center: true,
    required: true,
    value: (e) => normalizePeriod(metaOf(e).period),
    options: () => PERIOD_OPTS,
    toPatch: (v) => ({ period: v }),
    render: (e) => {
      const p = normalizePeriod(metaOf(e).period);
      return (
        <Pill className={PERIOD_STYLE[p] ?? PERIOD_FALLBACK}>
          {PERIOD_SHORT[p] ?? p}
        </Pill>
      );
    },
  },
  {
    key: "provider",
    label: "Proveedor",
    width: 130,
    kind: "select",
    value: (e) => String(metaOf(e).providerId ?? ""),
    options: (c) => c.providers,
    toPatch: (v) => ({ provider_id: v || null }),
    render: (e) => metaOf(e).providerName || <Dash />,
  },
  {
    key: "operator",
    label: "Tour operador",
    width: 150,
    kind: "select",
    value: (e) => String(metaOf(e).operatorId ?? ""),
    options: (c) => c.operators,
    toPatch: (v) => ({ tour_operator_id: v || null }),
    render: (e) => metaOf(e).operatorName || <Dash />,
  },
  {
    key: "leader",
    label: "Guía correo",
    width: 170,
    kind: "select",
    value: (e) => String(metaOf(e).tourLeaderId ?? ""),
    options: (c) => c.leaders,
    toPatch: (v) => ({ tour_leader_id: v || null }),
    render: (e) => metaOf(e).tourLeaderName || <Dash />,
  },
  {
    key: "leaderPhone",
    label: "Teléf. guía correo",
    width: 140,
    kind: "text",
    value: (e) => String(metaOf(e).leaderPhone ?? ""),
    toPatch: (v) => ({ tour_leader_phone: blank(v) }),
    render: (e) => (
      <span className="tabular-nums">
        {String(metaOf(e).leaderPhone ?? "") || <Dash />}
      </span>
    ),
  },
  {
    key: "city",
    label: "Ciudad",
    width: 110,
    kind: "text",
    value: (e) => String(metaOf(e).city ?? ""),
    toPatch: (v) => (v.trim() ? { city: v.trim() } : null),
    render: (e) => metaOf(e).city || <Dash />,
  },
  {
    key: "pax",
    label: "Pax",
    width: 66,
    kind: "number",
    center: true,
    value: (e) => String(metaOf(e).pax ?? 0),
    toPatch: (v) => {
      const n = parseInt(v, 10);
      return Number.isNaN(n) || n < 0 ? null : { pax: n };
    },
    render: (e) =>
      metaOf(e).pax ? (
        <span className="font-semibold tabular-nums">{metaOf(e).pax}</span>
      ) : (
        <Dash />
      ),
  },
  {
    // En Bruselas la hora ya va dentro de "Encuentro" (Hora y Punto de Encuentro).
    key: "arrival",
    label: "Llegada aprox.",
    width: 120,
    kind: "text",
    editable: (e) => !isBruselas(e),
    value: (e) => String(metaOf(e).arrivalTime ?? ""),
    toPatch: (v) => ({ arrival_time: blank(v) }),
    render: (e) => String(metaOf(e).arrivalTime ?? "") || <Dash />,
  },
  {
    key: "meeting",
    label: "Encuentro",
    width: 150,
    kind: "text",
    value: (e) => String(metaOf(e).meetingPoint ?? ""),
    toPatch: (v) => ({ meeting_point: v.trim() }),
    render: (e) => metaOf(e).meetingPoint || <Dash />,
  },
  ...SLOTS.map(
    (slot): Column => ({
      key: slot,
      label: SLOT_LABEL[slot],
      width: slot === "guide_lead_id" ? 180 : 160,
      kind: "guide",
      slot,
      value: (e) => (metaOf(e)[SLOT_META[slot]] as GuideRef | null)?.id ?? "",
    }),
  ),
  bruCol("visita", "Visita o tour", 200, "visitaOTour", "visita_o_tour"),
  bruCol("almuerzo", "Almuerzo", 150, "almuerzo", "almuerzo"),
  bruCol("cena", "Cena", 150, "cena", "cena"),
  bruCol("transporte", "Transporte", 150, "transporte", "transporte"),
  bruCol(
    "contactoTransporte",
    "Contacto transporte",
    160,
    "contactoTransporte",
    "contacto_transporte",
  ),
  {
    key: "status",
    label: "Estado",
    width: 118,
    kind: "select",
    required: true,
    value: (e) => statusOf(e),
    options: () => STATUS_OPTS,
    toPatch: (v) => ({ status: v }),
    render: (e) => {
      const s = statusOf(e);
      return <Pill className={STATUS_STYLE[s] ?? "bg-zinc-200 text-zinc-700"}>{s}</Pill>;
    },
  },
  {
    key: "notes",
    label: "Notas",
    width: 280,
    kind: "text",
    multiline: true,
    value: (e) => String(metaOf(e).notes ?? ""),
    toPatch: (v) => ({ notes: v.trim() }),
    render: (e) => metaOf(e).notes || <Dash />,
  },
];

const SELECT_W = 38; // ancho de la columna de casillas (solo admin)
const HEADER_H = 36; // alto de la cabecera fija
const HIDDEN_LS_KEY = "monthsheet.hiddenColumns.v1";
const HIDEABLE = COLUMNS.filter((c) => !c.fixed);
const HIDEABLE_KEYS = new Set(HIDEABLE.map((c) => c.key));

function loadHidden(): Set<string> {
  try {
    const raw = localStorage.getItem(HIDDEN_LS_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(
      Array.isArray(arr)
        ? arr.filter((k): k is string => typeof k === "string" && HIDEABLE_KEYS.has(k))
        : [],
    );
  } catch {
    return new Set();
  }
}

function Pill({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center h-5 px-2 rounded-full text-[11px] font-semibold ${className}`}
    >
      {children}
    </span>
  );
}

// ─── CELDA DE GUÍA (solo visual) ─────────────────────────────────────────────
const ASSIGN_DOT: Record<string, string> = {
  accepted: "bg-emerald-500",
  pending: "bg-amber-400",
  rejected: "bg-rose-500",
};

function GuideValue({
  ev,
  slot,
  guidesById,
}: {
  ev: CalendarEvent;
  slot: GuideSlot;
  guidesById: Map<string, GuideRef>;
}) {
  const m = metaOf(ev);
  const guide = m[SLOT_META[slot]] as GuideRef | null;
  const a = m.assignments?.[slot] as
    | { status: string; guideId: string }
    | undefined;

  if (!guide) {
    if (a?.status === "rejected") {
      const name = guidesById.get(a.guideId)?.name ?? "Guía";
      return (
        <span className="text-[11.5px] text-rose-600 truncate">
          ✕ {name} rechazó
        </span>
      );
    }
    return <Dash />;
  }

  return (
    <span className="flex items-center gap-1.5 min-w-0">
      <span
        className={`size-2 rounded-full shrink-0 ${ASSIGN_DOT[a?.status ?? ""] ?? "bg-base-content/20"}`}
        title={
          a?.status === "accepted"
            ? "Aceptado"
            : a?.status === "pending"
              ? "Pendiente de respuesta"
              : "Sin información"
        }
      />
      <span className="truncate">{guide.name}</span>
    </span>
  );
}

// ─── EDITOR DE CELDA (input / select) ────────────────────────────────────────
type Move = "down" | "right" | "left" | null;

function CellEditor({
  col,
  ev,
  ctx,
  initial,
  onCommit,
  onCancel,
}: {
  col: Column;
  ev: CalendarEvent;
  ctx: Ctx;
  initial?: string;
  onCommit: (raw: string, move: Move) => void;
  onCancel: () => void;
}) {
  const done = useRef(false);
  const ref = useRef<HTMLInputElement & HTMLSelectElement>(null);

  const finish = (raw: string, move: Move) => {
    if (done.current) return;
    done.current = true;
    onCommit(raw, move);
  };
  const cancel = () => {
    if (done.current) return;
    done.current = true;
    onCancel();
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    if (col.kind === "select") {
      try {
        (el as HTMLSelectElement).showPicker?.();
      } catch {
        /* algunos navegadores exigen gesto del usuario */
      }
    } else if (col.kind === "date") {
      /* el calendario del navegador se abre desde su icono */
    } else if (initial === undefined) {
      (el as HTMLInputElement).select?.();
    } else {
      const len = el.value.length;
      (el as HTMLInputElement).setSelectionRange?.(len, len);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Enter") {
      e.preventDefault();
      finish((e.target as HTMLInputElement).value, "down");
    } else if (e.key === "Tab") {
      e.preventDefault();
      finish((e.target as HTMLInputElement).value, e.shiftKey ? "left" : "right");
    }
  };

  const base =
    "absolute inset-0 w-full h-full px-2 text-[12.5px] bg-base-100 text-base-content outline-none ring-2 ring-primary ring-inset z-10";

  if (col.kind === "select") {
    const opts = col.options?.(ctx) ?? [];
    const current = col.value(ev);
    return (
      <select
        ref={ref}
        className={base}
        defaultValue={current}
        onChange={(e) => finish(e.target.value, null)}
        onBlur={cancel}
        onKeyDown={onKey}
      >
        {/* Permite dejar el campo vacío (proveedor, operador, guía correo) */}
        {!col.required && <option value="">—</option>}
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      ref={ref}
      className={`${base} ${col.center ? "text-center" : ""}`}
      type={col.kind === "number" ? "number" : col.kind === "date" ? "date" : "text"}
      min={col.kind === "number" ? 0 : undefined}
      defaultValue={initial ?? col.value(ev)}
      onBlur={(e) => finish(e.target.value, null)}
      onKeyDown={onKey}
    />
  );
}

// ─── SELECTOR DE GUÍA (popover) ──────────────────────────────────────────────
function GuidePicker({
  ev,
  slot,
  anchor,
  guidesById,
  onPick,
  onClear,
  onClose,
}: {
  ev: CalendarEvent;
  slot: GuideSlot;
  anchor: DOMRect;
  guidesById: Map<string, GuideRef>;
  onPick: (guideId: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const m = metaOf(ev);
  const [ids, setIds] = useState<Set<string> | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAssignableGuideIds(ev.date, normalizePeriod(m.period), ev.id)
      .then((s) => alive && setIds(s))
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev.id, ev.date]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const current = m[SLOT_META[slot]] as GuideRef | null;
  const takenElsewhere = new Set(
    SLOTS.filter((s) => s !== slot)
      .map((s) => (m[SLOT_META[s]] as GuideRef | null)?.id)
      .filter((x): x is string => !!x),
  );

  const list = [...(ids ?? [])]
    .filter((id) => !takenElsewhere.has(id))
    .map((id) => guidesById.get(id))
    .filter((g): g is GuideRef => !!g && norm(g.name).includes(norm(q)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const W = 270;
  const H = 340;
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - W - 8));
  const below = anchor.bottom + 4;
  const top = below + H > window.innerHeight ? Math.max(8, anchor.top - H - 4) : below;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000]"
      onMouseDown={onClose}
    >
      <div
        className="absolute bg-base-100 border border-base-content/15 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        style={{ top, left, width: W, maxHeight: H }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-3 pt-2.5 pb-2 border-b border-base-content/10">
          <p className="text-[11px] font-bold uppercase tracking-wider text-base-content/50">
            {SLOT_LABEL[slot]} · {ev.tour}
          </p>
          <div className="relative mt-2">
            <Search
              size={13}
              className="absolute left-2 top-1/2 -translate-y-1/2 opacity-40"
            />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar guía…"
              className="w-full h-8 pl-7 pr-2 text-xs rounded-lg border border-base-content/15 bg-base-100 outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-1 min-h-[80px]">
          {err ? (
            <p className="px-3 py-3 text-xs text-error">{err}</p>
          ) : ids === null ? (
            <div className="flex justify-center py-6">
              <span className="loading loading-spinner loading-sm text-primary" />
            </div>
          ) : list.length === 0 ? (
            <p className="px-3 py-4 text-xs text-base-content/50 leading-snug">
              {q
                ? "Sin coincidencias."
                : "Nadie disponible en esta franja. Los guías indican su disponibilidad desde la app."}
            </p>
          ) : (
            list.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onPick(g.id)}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-base-200"
              >
                <span className="truncate">{g.name}</span>
                {current?.id === g.id && (
                  <Check size={14} className="text-primary shrink-0" />
                )}
              </button>
            ))
          )}
        </div>

        {current && (
          <button
            type="button"
            onClick={onClear}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 border-t border-base-content/10 hover:bg-rose-50"
          >
            <UserMinus size={14} />
            Quitar a {current.name}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

// ─── MODALES PROPIOS (nada de ventanas del navegador) ────────────────────────
const BTN_WHITE =
  "h-9 px-4 rounded-lg text-sm font-semibold bg-white text-black border border-black/25 hover:bg-neutral-100 disabled:opacity-50";
const BTN_BLACK =
  "h-9 px-4 rounded-lg text-sm font-semibold bg-black text-white border border-black hover:bg-neutral-800 disabled:opacity-50 inline-flex items-center justify-center gap-2";

function ModalShell({
  title,
  subtitle,
  onClose,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-black/45"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        className={`w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[90vh] flex flex-col rounded-2xl bg-base-100 text-base-content border border-base-content/10 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-base-content/10">
          <div className="min-w-0">
            <h3 className="text-base font-bold leading-tight">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-base-content/55 truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 size-7 rounded-lg flex items-center justify-center text-base-content/50 hover:bg-base-200"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmState {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => Promise<void>;
}

function ConfirmModal({
  state,
  onClose,
}: {
  state: ConfirmState;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    try {
      await state.onConfirm();
    } finally {
      onClose();
    }
  }

  return (
    <ModalShell title={state.title} onClose={busy ? () => {} : onClose}>
      <div className="px-5 py-4 text-sm leading-relaxed overflow-y-auto">
        {state.body}
      </div>
      <div className="flex justify-end gap-2 px-5 py-3 border-t border-base-content/10">
        <button type="button" className={BTN_WHITE} onClick={onClose} disabled={busy}>
          {state.cancelLabel ?? "Cancelar"}
        </button>
        <button type="button" className={BTN_BLACK} onClick={accept} disabled={busy}>
          {busy && <span className="loading loading-spinner loading-xs" />}
          {state.confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

// Lista corta de los tours afectados ("Tour · fecha · ID").
function TourList({ events }: { events: CalendarEvent[] }) {
  const shown = events.slice(0, 6);
  return (
    <ul className="mt-3 rounded-lg border border-base-content/10 divide-y divide-base-content/10 text-[13px]">
      {shown.map((e) => (
        <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
          <span className="truncate font-medium">{e.tour}</span>
          <span className="shrink-0 text-xs text-base-content/55 tabular-nums">
            {fmtDate(e.date, "")}
            {metaOf(e).serviceId ? ` · ${metaOf(e).serviceId}` : ""}
          </span>
        </li>
      ))}
      {events.length > shown.length && (
        <li className="px-3 py-1.5 text-xs text-base-content/55">
          y {events.length - shown.length} más…
        </li>
      )}
    </ul>
  );
}

// Editar una fila: sus campos salen de COLUMNS, así que cualquier columna
// editable nueva aparece aquí sola.
function EditTourModal({
  ev,
  ctx,
  onSave,
  onClose,
}: {
  ev: CalendarEvent;
  ctx: Ctx;
  onSave: (patch: PatchObj) => Promise<void>;
  onClose: () => void;
}) {
  const fields = useMemo(
    () =>
      COLUMNS.filter(
        (c) =>
          c.toPatch &&
          c.kind !== "guide" &&
          c.kind !== "readonly" &&
          (!c.editable || c.editable(ev)),
      ),
    [ev],
  );
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((c) => [c.key, c.value(ev)])),
  );
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const patch: PatchObj = {};
    const bad: string[] = [];
    for (const c of fields) {
      const raw = vals[c.key] ?? "";
      if (raw === c.value(ev)) continue;
      const p = c.toPatch?.(raw);
      if (!p) bad.push(c.label);
      else Object.assign(patch, p);
    }
    if (bad.length) {
      setErr(`Valor no válido en: ${bad.join(", ")}`);
      return;
    }
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await onSave(patch);
      onClose();
    } catch (e) {
      setErr(errMsg(e));
      setBusy(false);
    }
  }

  const input =
    "w-full h-9 px-2.5 text-sm rounded-lg border border-base-content/20 bg-base-100 outline-none focus:border-primary";

  return (
    <ModalShell
      title="Editar tour"
      subtitle={`${ev.tour}${metaOf(ev).serviceId ? ` · ${metaOf(ev).serviceId}` : ""}`}
      onClose={busy ? () => {} : onClose}
      wide
    >
      <div className="px-5 py-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
        {fields.map((c) => (
          <label
            key={c.key}
            className={`flex flex-col gap-1 ${c.multiline ? "sm:col-span-2" : ""}`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/55">
              {c.label}
            </span>
            {c.kind === "select" ? (
              <select
                className={input}
                value={vals[c.key] ?? ""}
                onChange={(e) => setVals((v) => ({ ...v, [c.key]: e.target.value }))}
              >
                {!c.required && <option value="">—</option>}
                {(c.options?.(ctx) ?? []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : c.multiline ? (
              <textarea
                className={`${input} h-24 py-2 resize-none`}
                value={vals[c.key] ?? ""}
                onChange={(e) => setVals((v) => ({ ...v, [c.key]: e.target.value }))}
              />
            ) : (
              <input
                className={input}
                type={c.kind === "number" ? "number" : c.kind === "date" ? "date" : "text"}
                min={c.kind === "number" ? 0 : undefined}
                value={vals[c.key] ?? ""}
                onChange={(e) => setVals((v) => ({ ...v, [c.key]: e.target.value }))}
              />
            )}
          </label>
        ))}
      </div>
      {err && (
        <p className="px-5 pb-2 text-xs font-medium text-rose-600">{err}</p>
      )}
      <div className="flex justify-end gap-2 px-5 py-3 border-t border-base-content/10">
        <button type="button" className={BTN_WHITE} onClick={onClose} disabled={busy}>
          Cancelar
        </button>
        <button type="button" className={BTN_BLACK} onClick={submit} disabled={busy}>
          {busy && <span className="loading loading-spinner loading-xs" />}
          Guardar cambios
        </button>
      </div>
    </ModalShell>
  );
}

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────
export default function MonthSheet({
  selectedDate,
  events,
  allEvents,
  onSelectEvent,
  onUpdate,
  onAssignGuide,
  onUnassignGuide,
  onChanged,
}: MonthSheetProps) {
  const { isAdmin } = useAuth();
  const monthKey = selectedDate.slice(0, 7);
  const today = todayStr();

  // ── Filtros propios de la hoja ──
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [onlyNoGuide, setOnlyNoGuide] = useState(false);

  // ── Columnas ocultas ──
  const [hidden, setHidden] = useState<Set<string>>(loadHidden);
  const [colMenu, setColMenu] = useState<DOMRect | null>(null);
  const colBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_LS_KEY, JSON.stringify([...hidden]));
    } catch {
      /* sin almacenamiento: la elección solo dura la sesión */
    }
  }, [hidden]);

  const visibleCols = useMemo(
    () => COLUMNS.filter((c) => c.fixed || !hidden.has(c.key)),
    [hidden],
  );
  const selW = isAdmin ? SELECT_W : 0;

  // Posición "left" de las columnas fijas y ancho total de la tabla.
  const { lefts, stickyTotal, tableWidth } = useMemo(() => {
    const map = new Map<string, number>();
    let x = selW;
    let total = selW;
    for (const c of visibleCols) {
      if (c.fixed) {
        map.set(c.key, x);
        x += c.width;
      }
      total += c.width;
    }
    return { lefts: map, stickyTotal: x, tableWidth: total };
  }, [visibleCols, selW]);

  // Para cada columna visible: las ocultas que vienen justo detrás de ella.
  const hiddenAfter = useMemo(() => {
    const map = new Map<string, Column[]>();
    let last: string | null = null;
    for (const c of COLUMNS) {
      if (c.fixed || !hidden.has(c.key)) last = c.key;
      else if (last) map.set(last, [...(map.get(last) ?? []), c]);
    }
    return map;
  }, [hidden]);

  const showColumns = useCallback((keys: string[]) => {
    setHidden((h) => {
      const n = new Set(h);
      keys.forEach((k) => n.delete(k));
      return n;
    });
  }, []);

  // ── Selección / edición ──
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClicked = useRef<number | null>(null);
  const [active, setActive] = useState<{ id: string; k: string } | null>(null);
  const [editing, setEditing] = useState<{
    id: string;
    k: string;
    initial?: string;
  } | null>(null);
  const [picker, setPicker] = useState<{
    id: string;
    slot: GuideSlot;
    anchor: DOMRect;
  } | null>(null);

  // ── Modales ──
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [editTourId, setEditTourId] = useState<string | null>(null);

  // ── Estado de guardado ──
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "error"; msg: string } | null>(
    null,
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const focusGrid = () => containerRef.current?.focus({ preventScroll: true });

  // ── Barra de scroll horizontal fija (siempre visible abajo) ──
  const trackRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState({ left: 0, width: 100, show: false });

  const syncBar = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const show = scrollWidth > clientWidth + 1;
    const width = show ? Math.max(8, (clientWidth / scrollWidth) * 100) : 100;
    const left = show
      ? (scrollLeft / (scrollWidth - clientWidth)) * (100 - width)
      : 0;
    setBar((b) =>
      b.show === show &&
      Math.abs(b.left - left) < 0.05 &&
      Math.abs(b.width - width) < 0.05
        ? b
        : { left, width, show },
    );
  }, []);

  function onThumbDown(e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const el = containerRef.current;
    const track = trackRef.current;
    if (!el || !track) return;
    const startX = e.clientX;
    const startLeft = el.scrollLeft;
    const travel = track.clientWidth * (1 - bar.width / 100);
    const ratio = travel > 0 ? (el.scrollWidth - el.clientWidth) / travel : 0;
    const move = (ev: PointerEvent) => {
      el.scrollLeft = startLeft + (ev.clientX - startX) * ratio;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function onTrackDown(e: React.PointerEvent) {
    const el = containerRef.current;
    const track = trackRef.current;
    if (!el || !track) return;
    const rect = track.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    el.scrollTo({
      left: frac * el.scrollWidth - el.clientWidth / 2,
      behavior: "smooth",
    });
  }

  // ── Guías (para nombres en el selector y rechazos) ──
  const [guidesById, setGuidesById] = useState<Map<string, GuideRef>>(
    new Map(),
  );
  useEffect(() => {
    let alive = true;
    fetchVisibleGuides()
      .then((m) => alive && setGuidesById(m))
      .catch(() => {
        /* sin lista: el selector mostrará vacío, la hoja sigue funcionando */
      });
    return () => {
      alive = false;
    };
  }, []);

  // ── Opciones de los desplegables (de todos los tours, sin filtrar) ──
  const ctx: Ctx = useMemo(() => {
    const collect = (idKey: string, nameKey: string): Option[] => {
      const map = new Map<string, string>();
      for (const e of allEvents) {
        const m = metaOf(e);
        if (m[idKey] && m[nameKey]) map.set(m[idKey], m[nameKey]);
      }
      return [...map.entries()]
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label));
    };
    return {
      providers: collect("providerId", "providerName"),
      operators: collect("operatorId", "operatorName"),
      leaders: collect("tourLeaderId", "tourLeaderName"),
      guidesById,
    };
  }, [allEvents, guidesById]);

  // ── Datos del mes ──
  const monthEvents = useMemo(
    () => events.filter((e) => e.date.startsWith(monthKey)),
    [events, monthKey],
  );

  const stats = useMemo(() => {
    const byStatus: Record<string, number> = {};
    let pax = 0;
    let noGuide = 0;
    for (const e of monthEvents) {
      const s = statusOf(e);
      byStatus[s] = (byStatus[s] ?? 0) + 1;
      if (s !== "Cancelado") {
        pax += Number(metaOf(e).pax ?? 0);
      }
      // Misma regla que el triángulo del tablero y el aviso de 72 h.
      if (isTourWithoutGuide(e)) noGuide++;
    }
    return { byStatus, pax, noGuide };
  }, [monthEvents]);

  const visible = useMemo(() => {
    const q = norm(search.trim());
    return monthEvents.filter((e) => {
      const s = statusOf(e);
      if (statusFilter && s !== statusFilter) return false;
      if (onlyNoGuide && !isTourWithoutGuide(e)) return false;
      if (!q) return true;
      const m = metaOf(e);
      const hay = [
        e.tour,
        m.serviceId,
        m.operatorName,
        m.providerName,
        m.tourLeaderName,
        m.city,
        m.notes,
        m.meetingPoint,
        m.visitaOTour,
        m.almuerzo,
        m.cena,
        m.transporte,
        m.contactoTransporte,
        ...SLOTS.map((sl) => m[SLOT_META[sl]]?.name),
      ]
        .filter(Boolean)
        .join(" ");
      return norm(hay).includes(q);
    });
  }, [monthEvents, search, statusFilter, onlyNoGuide]);

  // Lista plana, ordenada por fecha → franja → hora → nombre.
  const rows = useMemo(
    () =>
      [...visible].sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (PERIOD_ORDER[normalizePeriod(metaOf(a).period)] ?? 9) -
            (PERIOD_ORDER[normalizePeriod(metaOf(b).period)] ?? 9) ||
          a.time.localeCompare(b.time) ||
          a.tour.localeCompare(b.tour),
      ),
    [visible],
  );
  const rowIndex = useMemo(
    () => new Map(rows.map((e, i) => [e.id, i])),
    [rows],
  );
  // Primera fila de cada día: lleva la línea de separación y el ancla de "hoy".
  const firstOfDay = useMemo(() => {
    const s = new Set<string>();
    let prev = "";
    for (const e of rows) {
      if (e.date !== prev) s.add(e.id);
      prev = e.date;
    }
    return s;
  }, [rows]);

  const findEvent = useCallback(
    (id: string) =>
      rows.find((r) => r.id === id) ?? allEvents.find((r) => r.id === id),
    [rows, allEvents],
  );

  // Selección: se descartan las filas que ya no están (filtro, borrado, otro mes).
  useEffect(() => {
    setSelected((s) => {
      if (s.size === 0) return s;
      const ids = new Set(rows.map((r) => r.id));
      const next = new Set([...s].filter((id) => ids.has(id)));
      return next.size === s.size ? s : next;
    });
  }, [rows]);

  const selectedEvents = useMemo(
    () => rows.filter((r) => selected.has(r.id)),
    [rows, selected],
  );
  const allSelected = rows.length > 0 && selectedEvents.length === rows.length;
  const someSelected = selectedEvents.length > 0 && !allSelected;

  function toggleRow(id: string, shift: boolean) {
    const idx = rowIndex.get(id) ?? 0;
    const last = lastClicked.current; // se lee ya: el updater se ejecuta más tarde
    setSelected((s) => {
      const n = new Set(s);
      if (shift && last !== null) {
        const [a, b] = [last, idx].sort((x, y) => x - y);
        const on = !s.has(id);
        for (let i = a; i <= b; i++) {
          if (on) n.add(rows[i].id);
          else n.delete(rows[i].id);
        }
      } else if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    lastClicked.current = idx;
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
    lastClicked.current = null;
  }

  useEffect(() => {
    syncBar();
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(syncBar);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [syncBar, rows.length, visibleCols.length, selW]);

  // ── Al abrir un mes: ir al día de hoy (si está en el mes) ──
  const hasData = monthEvents.length > 0;
  useEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    const el = box.querySelector(`[data-day="${today}"]`);
    if (el) {
      box.scrollTop +=
        el.getBoundingClientRect().top -
        box.getBoundingClientRect().top -
        HEADER_H;
    } else box.scrollTo({ top: 0 });
    setActive(null);
    setEditing(null);
    setSelected(new Set());
    lastClicked.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey, hasData]);

  // ── Mantener visible la celda activa ──
  useEffect(() => {
    if (!active) return;
    containerRef.current
      ?.querySelector(`[data-cell="${active.id}:${active.k}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Si se oculta la columna activa, la selección de celda vuelve a la fecha.
  useEffect(() => {
    if (active && !visibleCols.some((c) => c.key === active.k)) {
      setActive({ id: active.id, k: "date" });
      setEditing(null);
    }
  }, [visibleCols, active]);

  // ── Guardado ──
  const run = useCallback(
    async (ev: CalendarEvent, colKey: string, job: () => Promise<void>) => {
      const key = `${ev.id}:${colKey}`;
      setSaving((s) => new Set(s).add(key));
      try {
        await job();
        setSavedKey(key);
        setTimeout(() => setSavedKey((k) => (k === key ? null : k)), 1100);
      } catch (err) {
        setToast({ kind: "error", msg: errMsg(err) });
      } finally {
        setSaving((s) => {
          const n = new Set(s);
          n.delete(key);
          return n;
        });
      }
    },
    [],
  );

  function saveCell(ev: CalendarEvent, col: Column, raw: string) {
    if (!col.toPatch || raw === col.value(ev)) return;
    const patch = col.toPatch(raw);
    if (!patch) return;

    const go = () => run(ev, col.key, () => onUpdate(ev.id, asPatch(patch)));

    if (col.key === "status" && raw === "Cancelado") {
      setConfirm({
        title: "Cancelar tour",
        body: (
          <p>
            ¿Seguro que quieres marcar como <b>Cancelado</b> el tour{" "}
            <b>{ev.tour}</b>?
          </p>
        ),
        confirmLabel: "Sí, cancelar",
        cancelLabel: "No",
        onConfirm: go,
      });
      return;
    }
    void go();
  }

  // ── Duplicar / Borrar / Editar ──
  function askDuplicate() {
    const evs = selectedEvents;
    if (evs.length === 0) return;
    setConfirm({
      title: evs.length === 1 ? "Duplicar tour" : `Duplicar ${evs.length} tours`,
      body: (
        <>
          <p>
            Se creará una copia con <b>toda la información</b> del tour (fecha,
            franja, proveedor, pax, notas…). No se copian los guías asignados.
          </p>
          <p className="mt-2">
            El ID de servicio de la copia será el original terminado en{" "}
            <b>X1</b> (o <b>X2</b>, <b>X3</b>… si ya existe). Después puedes
            cambiarlo.
          </p>
          <TourList events={evs} />
        </>
      ),
      confirmLabel: evs.length === 1 ? "Duplicar" : `Duplicar ${evs.length}`,
      onConfirm: async () => {
        const made: string[] = [];
        try {
          // En serie: así cada copia ve las anteriores y el X1/X2 no se pisa.
          for (const e of evs) {
            const r = await duplicateTour(e.id);
            made.push(r.serviceId ?? "(sin ID)");
          }
          setSelected(new Set());
          setToast({
            kind: "ok",
            msg: `Duplicado: ${made.join(", ")}`,
          });
        } catch (err) {
          setToast({
            kind: "error",
            msg:
              (made.length ? `Se duplicaron ${made.length} (${made.join(", ")}). ` : "") +
              errMsg(err),
          });
        } finally {
          if (made.length) await onChanged?.();
        }
      },
    });
  }

  function askDelete() {
    const evs = selectedEvents;
    if (evs.length === 0) return;
    const ids = evs.map((e) => e.id);
    setConfirm({
      title: evs.length === 1 ? "Borrar tour" : `Borrar ${evs.length} tours`,
      body: (
        <>
          <p>
            {evs.length === 1
              ? "Vas a borrar este tour."
              : `Vas a borrar estos ${evs.length} tours.`}{" "}
            Se eliminará también <b>de forma permanente de la base de datos</b>,
            con sus guías asignados. Esta acción no se puede deshacer.
          </p>
          <TourList events={evs} />
        </>
      ),
      confirmLabel: "Borrar",
      onConfirm: async () => {
        try {
          await deleteTours(ids);
          setSelected(new Set());
          setToast({
            kind: "ok",
            msg: ids.length === 1 ? "Tour borrado" : `${ids.length} tours borrados`,
          });
          await onChanged?.();
        } catch (err) {
          setToast({ kind: "error", msg: errMsg(err) });
        }
      },
    });
  }

  function openEdit() {
    if (selectedEvents.length === 1) setEditTourId(selectedEvents[0].id);
  }

  // ── Navegación ──
  const moveTo = useCallback(
    (dr: number, dc: number, from?: { id: string; k: string } | null) => {
      const cur = from ?? active;
      if (!cur || rows.length === 0) return;
      const r = rowIndex.get(cur.id) ?? 0;
      const c = Math.max(0, visibleCols.findIndex((x) => x.key === cur.k));
      const nr = Math.min(Math.max(r + dr, 0), rows.length - 1);
      const nc = Math.min(Math.max(c + dc, 0), visibleCols.length - 1);
      setActive({ id: rows[nr].id, k: visibleCols[nc].key });
    },
    [active, rows, rowIndex, visibleCols],
  );

  function startEdit(id: string, k: string, initial?: string, cell?: Element | null) {
    if (!isAdmin) return;
    const col = COLUMNS.find((c) => c.key === k);
    const ev = findEvent(id);
    if (!col || !ev || col.kind === "readonly") return;
    if (col.editable && !col.editable(ev)) return;
    if (col.kind === "guide" && col.slot) {
      const el =
        cell ?? containerRef.current?.querySelector(`[data-cell="${id}:${k}"]`);
      if (el) setPicker({ id, slot: col.slot, anchor: el.getBoundingClientRect() });
      return;
    }
    setEditing({ id, k, initial });
  }

  function onGridKey(e: React.KeyboardEvent) {
    if (e.target !== e.currentTarget || editing || picker) return;
    if (rows.length === 0) return;

    if (!active) {
      if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Enter", "Tab"].includes(e.key)) {
        e.preventDefault();
        setActive({ id: rows[0].id, k: visibleCols[0].key });
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        return moveTo(1, 0);
      case "ArrowUp":
        e.preventDefault();
        return moveTo(-1, 0);
      case "ArrowRight":
        e.preventDefault();
        return moveTo(0, 1);
      case "ArrowLeft":
        e.preventDefault();
        return moveTo(0, -1);
      case "Tab":
        e.preventDefault();
        return moveTo(0, e.shiftKey ? -1 : 1);
      case "Enter":
      case "F2":
        e.preventDefault();
        return startEdit(active.id, active.k);
      case "Escape":
        if (selected.size > 0) {
          e.preventDefault();
          setSelected(new Set());
        }
        return;
      case " ":
        if (isAdmin) {
          e.preventDefault();
          toggleRow(active.id, e.shiftKey);
        }
        return;
      default:
        // Escribir directamente en una celda de texto la empieza a editar.
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const kind = COLUMNS.find((c) => c.key === active.k)?.kind;
          if (kind === "text" || kind === "number") {
            e.preventDefault();
            startEdit(active.id, active.k, e.key);
          }
        }
    }
  }

  function commitEditor(ev: CalendarEvent, col: Column, raw: string, move: Move) {
    const cur = editing;
    setEditing(null);
    saveCell(ev, col, raw);
    if (cur && move === "down") moveTo(1, 0, cur);
    else if (cur && move === "right") moveTo(0, 1, cur);
    else if (cur && move === "left") moveTo(0, -1, cur);
    focusGrid();
  }

  const pickerEvent = picker ? findEvent(picker.id) : null;
  const editTour = editTourId ? findEvent(editTourId) : null;

  const monthTitle = (() => {
    const [y, m] = monthKey.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("es-ES", {
      month: "long",
      year: "numeric",
    });
  })();

  const hiddenCount = hidden.size;
  const nSel = selectedEvents.length;

  const actBtn =
    "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-40 disabled:cursor-not-allowed";

  // ── Render ──
  return (
    <div className="h-full bg-base-100 border border-base-content/10 rounded-xl shadow-xs overflow-hidden flex flex-col relative">
      {/* BARRA SUPERIOR: búsqueda + resumen + filtros rápidos */}
      <div className="flex-none flex flex-wrap items-center gap-2 px-3 py-2 border-b border-base-content/10 bg-base-100">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-40"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tour, ID, guía, operador…"
            className="h-8 w-64 pl-8 pr-7 text-xs rounded-lg border border-base-content/15 bg-base-100 outline-none focus:border-primary"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 opacity-40 hover:opacity-80"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Chip
            active={!statusFilter && !onlyNoGuide}
            onClick={() => {
              setStatusFilter("");
              setOnlyNoGuide(false);
            }}
          >
            Todos <b>{monthEvents.length}</b>
          </Chip>
          {STATUSES.map((s) => (
            <Chip
              key={s}
              active={statusFilter === s}
              onClick={() => setStatusFilter(statusFilter === s ? "" : s)}
              dot={STATUS_DOT[s]}
            >
              {s} <b>{stats.byStatus[s] ?? 0}</b>
            </Chip>
          ))}
          <Chip
            active={onlyNoGuide}
            onClick={() => setOnlyNoGuide((v) => !v)}
            tone="warn"
          >
            Sin guía <b>{stats.noGuide}</b>
          </Chip>
        </div>

        <div className="ml-auto flex items-center gap-3 text-xs text-base-content/55">
          <span>
            <b className="text-base-content/80 tabular-nums">{stats.pax}</b> pax
          </span>
          {!isAdmin && <span className="hidden xl:inline">Solo lectura</span>}
        </div>
      </div>

      {/* BARRA DE ACCIONES: selección + columnas */}
      <div className="flex-none flex flex-wrap items-center gap-2 px-3 py-2 border-b border-base-content/10 bg-base-200/40">
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={askDuplicate}
              disabled={nSel === 0}
              className={`${actBtn} border-base-content/20 hover:bg-base-200`}
            >
              <Copy size={14} /> Duplicar
            </button>
            <button
              type="button"
              onClick={openEdit}
              disabled={nSel !== 1}
              title={nSel > 1 ? "Selecciona una sola fila para editarla" : undefined}
              className={`${actBtn} border-base-content/20 hover:bg-base-200`}
            >
              <Pencil size={14} /> Editar
            </button>
            <button
              type="button"
              onClick={askDelete}
              disabled={nSel === 0}
              className={`${actBtn} border-rose-300 text-rose-700 hover:bg-rose-50`}
            >
              <Trash2 size={14} /> Borrar
            </button>

            <span className="text-xs text-base-content/55 ml-1">
              {nSel > 0 ? (
                <>
                  <b className="text-base-content/80 tabular-nums">{nSel}</b>{" "}
                  {nSel === 1 ? "seleccionado" : "seleccionados"} ·{" "}
                  <button
                    type="button"
                    onClick={() => setSelected(new Set())}
                    className="underline hover:text-base-content"
                  >
                    limpiar
                  </button>
                </>
              ) : (
                "Marca filas con la casilla (Mayús para un rango)"
              )}
            </span>
          </>
        )}

        <button
          ref={colBtnRef}
          type="button"
          onClick={() =>
            setColMenu(
              colMenu ? null : (colBtnRef.current?.getBoundingClientRect() ?? null),
            )
          }
          className={`${actBtn} ml-auto border-base-content/20 hover:bg-base-200`}
        >
          <Eye size={14} /> Columnas
          {hiddenCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold">
              {hiddenCount} {hiddenCount === 1 ? "oculta" : "ocultas"}
            </span>
          )}
        </button>
      </div>

      {/* TABLA — cabeceras fijas, solo se desplaza el cuerpo */}
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={onGridKey}
        onScroll={syncBar}
        className="month-sheet-scroll flex-1 min-h-0 overflow-auto outline-none"
      >
        {rows.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-base-content/50">
            {monthEvents.length === 0
              ? `No hay tours en ${monthTitle}`
              : "Ningún tour coincide con los filtros"}
          </div>
        ) : (
          <table
            className="border-separate border-spacing-0 table-fixed text-[12.5px]"
            style={{ width: tableWidth }}
          >
            <colgroup>
              {isAdmin && <col style={{ width: SELECT_W }} />}
              {visibleCols.map((c) => (
                <col key={c.key} style={{ width: c.width }} />
              ))}
            </colgroup>

            <thead>
              <tr>
                {isAdmin && (
                  <th
                    className="sticky top-0 left-0 z-30 h-9 px-0 bg-base-200 border-b border-r border-base-content/10 text-center"
                    style={{ height: HEADER_H }}
                  >
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs align-middle"
                      checked={allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someSelected;
                      }}
                      onChange={toggleAll}
                      title="Seleccionar todas las filas visibles"
                    />
                  </th>
                )}
                {visibleCols.map((c) => {
                  const hid = hiddenAfter.get(c.key);
                  return (
                    <th
                      key={c.key}
                      style={{
                        height: HEADER_H,
                        ...(c.fixed ? { left: lefts.get(c.key) } : null),
                      }}
                      className={[
                        "sticky top-0 h-9 px-2 text-left text-[10.5px] font-bold uppercase tracking-wider text-base-content/55 bg-base-200 border-b border-r border-base-content/10 whitespace-nowrap overflow-hidden text-ellipsis",
                        c.fixed ? "z-30" : "z-20",
                        c.center ? "text-center" : "",
                        hid ? "pr-9" : "",
                      ].join(" ")}
                    >
                      {c.label}
                      {hid && (
                        <button
                          type="button"
                          onClick={() => showColumns(hid.map((h) => h.key))}
                          title={`Mostrar: ${hid.map((h) => h.label).join(", ")}`}
                          className="absolute right-0 top-0 h-full px-1.5 flex items-center gap-0.5 bg-amber-100 text-amber-800 hover:bg-amber-200 border-l border-amber-300 normal-case tracking-normal"
                        >
                          <EyeOff size={11} />
                          <span className="text-[10px] font-bold">{hid.length}</span>
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {rows.map((ev, ri) => {
                const cancelled = statusOf(ev) === "Cancelado";
                const stripe = eventProviderColor(metaOf(ev));
                const rowBg = ROW_STYLE[statusOf(ev)] ?? ROW_DEFAULT;
                const isSel = selected.has(ev.id);
                const dayStart = firstOfDay.has(ev.id);
                const firstKey = isAdmin ? "__sel" : visibleCols[0].key;

                // Estilos comunes de la celda: franja del proveedor, separador
                // de día y velo azul si la fila está seleccionada.
                const common = (key: string): React.CSSProperties => ({
                  scrollMarginTop: HEADER_H,
                  scrollMarginLeft: stickyTotal,
                  ...(key === firstKey
                    ? { borderLeft: `4px solid ${stripe}` }
                    : null),
                  ...(dayStart && ri > 0
                    ? { borderTop: "2px solid rgba(15,23,42,0.45)" }
                    : null),
                  ...(isSel
                    ? { boxShadow: "inset 0 0 0 9999px rgba(37,99,235,0.16)" }
                    : null),
                });

                return (
                  <tr
                    key={ev.id}
                    data-day={dayStart ? ev.date : undefined}
                    className={`group ${cancelled ? "opacity-60" : ""}`}
                  >
                    {isAdmin && (
                      <td
                        style={common("__sel")}
                        onMouseDown={(e) => {
                          // Mayús + clic no debe seleccionar texto del navegador.
                          if (e.shiftKey) e.preventDefault();
                        }}
                        onClick={(e) => toggleRow(ev.id, e.shiftKey)}
                        className={`sticky left-0 z-10 h-9 px-0 text-center border-b border-r border-black/10 cursor-pointer select-none ${rowBg}`}
                      >
                        <input
                          type="checkbox"
                          className="checkbox checkbox-xs align-middle pointer-events-none"
                          checked={isSel}
                          readOnly
                          tabIndex={-1}
                        />
                      </td>
                    )}

                    {visibleCols.map((col) => {
                      const isActive = active?.id === ev.id && active.k === col.key;
                      const isEditing = editing?.id === ev.id && editing.k === col.key;
                      const key = `${ev.id}:${col.key}`;
                      const isSaving = saving.has(key);
                      const provBg =
                        col.key === "provider" && metaOf(ev).providerId
                          ? eventProviderColor(metaOf(ev))
                          : null;
                      const missingLead =
                        col.slot === "guide_lead_id" &&
                        !metaOf(ev).guideLead &&
                        !cancelled;
                      const locked = col.editable ? !col.editable(ev) : false;

                      return (
                        <td
                          key={col.key}
                          data-cell={key}
                          onMouseDown={(e) => {
                            if (isEditing) return;
                            const wasActive = isActive;
                            setActive({ id: ev.id, k: col.key });
                            focusGrid();
                            // En celdas tipo "pastilla" un segundo clic abre el editor.
                            if (
                              wasActive &&
                              (col.kind === "guide" || col.kind === "select")
                            ) {
                              e.preventDefault();
                              startEdit(ev.id, col.key, undefined, e.currentTarget);
                            }
                          }}
                          onDoubleClick={(e) =>
                            startEdit(ev.id, col.key, undefined, e.currentTarget)
                          }
                          style={{
                            ...common(col.key),
                            ...(col.fixed ? { left: lefts.get(col.key) } : null),
                            ...(provBg && savedKey !== key
                              ? { backgroundColor: provBg, color: textOn(provBg) }
                              : null),
                          }}
                          className={[
                            "relative h-9 px-2 border-b border-r border-black/10 overflow-hidden whitespace-nowrap text-ellipsis transition-colors text-slate-800",
                            col.fixed ? "sticky z-10" : "",
                            savedKey === key
                              ? "bg-emerald-300"
                              : missingLead
                                ? "bg-rose-200"
                                : provBg
                                  ? ""
                                  : rowBg,
                            col.center ? "text-center" : "",
                            col.kind === "readonly" || locked || !isAdmin
                              ? ""
                              : "cursor-cell",
                            isActive
                              ? "outline outline-2 outline-primary [outline-offset:-2px] z-[5]"
                              : "",
                          ].join(" ")}
                        >
                          {isEditing ? (
                            <CellEditor
                              col={col}
                              ev={ev}
                              ctx={ctx}
                              initial={editing?.initial}
                              onCommit={(raw, move) =>
                                commitEditor(ev, col, raw, move)
                              }
                              onCancel={() => {
                                setEditing(null);
                                focusGrid();
                              }}
                            />
                          ) : col.kind === "guide" && col.slot ? (
                            <GuideValue
                              ev={ev}
                              slot={col.slot}
                              guidesById={guidesById}
                            />
                          ) : col.render ? (
                            col.render(ev, ctx)
                          ) : (
                            col.value(ev) || <Dash />
                          )}

                          {/* Columna del tour: abrir el tour completo */}
                          {col.key === "tour" && !isEditing && (
                            <button
                              type="button"
                              title="Abrir tour"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={() => onSelectEvent(ev.id)}
                              className="absolute right-1 top-1/2 -translate-y-1/2 size-6 rounded-md hidden group-hover:flex items-center justify-center bg-base-100 border border-base-content/15 text-base-content/60 hover:text-primary"
                            >
                              <ExternalLink size={12} />
                            </button>
                          )}

                          {isSaving && (
                            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 loading loading-spinner loading-xs text-primary" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Barra de scroll horizontal siempre visible */}
      <style>{`.month-sheet-scroll::-webkit-scrollbar:horizontal{height:0}`}</style>
      {bar.show && (
        <div className="flex-none px-3 py-2 border-t border-base-content/10 bg-base-100">
          <div
            ref={trackRef}
            onPointerDown={onTrackDown}
            className="relative h-2.5 rounded-full bg-base-content/10 cursor-pointer"
          >
            <div
              onPointerDown={onThumbDown}
              className="absolute top-0 h-full rounded-full bg-base-content/35 hover:bg-base-content/55 active:bg-primary transition-colors cursor-grab active:cursor-grabbing touch-none"
              style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
            />
          </div>
        </div>
      )}

      {/* Selector de guía */}
      {picker && pickerEvent && (
        <GuidePicker
          ev={pickerEvent}
          slot={picker.slot}
          anchor={picker.anchor}
          guidesById={guidesById}
          onClose={() => {
            setPicker(null);
            focusGrid();
          }}
          onPick={(guideId) => {
            const { slot } = picker;
            setPicker(null);
            focusGrid();
            void run(pickerEvent, slot, () =>
              onAssignGuide(pickerEvent.id, guideId, slot),
            );
          }}
          onClear={() => {
            const { slot } = picker;
            setPicker(null);
            focusGrid();
            void run(pickerEvent, slot, () =>
              onUnassignGuide(pickerEvent.id, slot),
            );
          }}
        />
      )}

      {/* Menú de columnas */}
      {colMenu &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000]"
            onMouseDown={() => setColMenu(null)}
          >
            <div
              className="absolute w-60 max-h-[70vh] flex flex-col bg-base-100 border border-base-content/15 rounded-xl shadow-2xl overflow-hidden"
              style={{
                top: colMenu.bottom + 4,
                left: Math.max(8, Math.min(colMenu.right - 240, window.innerWidth - 248)),
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-3 py-2 border-b border-base-content/10">
                <p className="text-[11px] font-bold uppercase tracking-wider text-base-content/50">
                  Columnas
                </p>
                <button
                  type="button"
                  disabled={hiddenCount === 0}
                  onClick={() => setHidden(new Set())}
                  className="text-xs font-semibold text-primary disabled:opacity-40"
                >
                  Mostrar todas
                </button>
              </div>
              <div className="overflow-y-auto py-1">
                {HIDEABLE.map((c) => {
                  const on = !hidden.has(c.key);
                  return (
                    <label
                      key={c.key}
                      className="flex items-center gap-2.5 px-3 py-1.5 text-[13px] cursor-pointer hover:bg-base-200"
                    >
                      <input
                        type="checkbox"
                        className="checkbox checkbox-xs"
                        checked={on}
                        onChange={() =>
                          setHidden((h) => {
                            const n = new Set(h);
                            if (on) n.add(c.key);
                            else n.delete(c.key);
                            return n;
                          })
                        }
                      />
                      <span className={on ? "" : "text-base-content/45"}>{c.label}</span>
                    </label>
                  );
                })}
              </div>
              <p className="px-3 py-2 text-[11px] leading-snug text-base-content/50 border-t border-base-content/10">
                Fecha y Tour siempre se ven. Las ocultas quedan marcadas en la
                cabecera.
              </p>
            </div>
          </div>,
          document.body,
        )}

      {/* Modales */}
      {confirm && (
        <ConfirmModal state={confirm} onClose={() => setConfirm(null)} />
      )}
      {editTour && (
        <EditTourModal
          ev={editTour}
          ctx={ctx}
          onClose={() => {
            setEditTourId(null);
            focusGrid();
          }}
          onSave={async (patch) => {
            await onUpdate(editTour.id, asPatch(patch));
            setToast({ kind: "ok", msg: "Cambios guardados" });
          }}
        />
      )}

      {/* Aviso */}
      {toast && (
        <div
          className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2 rounded-xl text-xs font-medium shadow-lg max-w-[80%] ${
            toast.kind === "ok"
              ? "bg-emerald-600 text-white"
              : "bg-error text-error-content"
          }`}
        >
          <span className="truncate">{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
  dot,
  tone,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  dot?: string;
  tone?: "warn";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs border transition-colors",
        active
          ? "bg-base-content text-base-100 border-base-content"
          : tone === "warn"
            ? "border-rose-300 text-rose-700 hover:bg-rose-50"
            : "border-base-content/15 text-base-content/70 hover:bg-base-200",
      ].join(" ")}
    >
      {dot && <span className={`size-2 rounded-full ${dot}`} />}
      {children}
    </button>
  );
}