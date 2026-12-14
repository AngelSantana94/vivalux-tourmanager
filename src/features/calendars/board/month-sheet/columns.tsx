import {
  normalizePeriod,
  type TourUpdateInput,
} from "../../../../shared/domain/tours";
import { getTodayStr } from "../../../../shared/utils/date";
import {
  PERIOD_FALLBACK,
  PERIOD_OPTS,
  PERIOD_SHORT,
  PERIOD_STYLE,
  SLOTS,
  SLOT_LABEL,
  STATUS_OPTS,
  STATUS_STYLE,
} from "./constants";
import Dash from "./Dash";
import {
  blank,
  fmtDate,
  isBruselas,
  metaOf,
  slotGuide,
  statusOf,
} from "./helpers";
import Pill from "./Pill";
import type { BruMetaKey, Column } from "./types";

// ─── COLUMNAS DE LA HOJA ────────────────────────────────────────────────────
// Una sola lista manda en todo: la tabla, la edición en la celda, el modal
// "Editar tour" y el menú de columnas salen de aquí. Para añadir una columna
// basta con añadirla a esta lista.

// Columnas exclusivas de la agenda de Bruselas: solo se editan en esos tours.
const bruCol = (
  key: string,
  label: string,
  width: number,
  metaKey: BruMetaKey,
  patch: (v: string | null) => TourUpdateInput,
): Column => ({
  key,
  label,
  width,
  kind: "text",
  editable: isBruselas,
  value: (e) => String(metaOf(e)[metaKey] ?? ""),
  toPatch: (v) => patch(blank(v)),
  render: (e) => String(metaOf(e)[metaKey] ?? "") || <Dash />,
});

export const COLUMNS: Column[] = [
  {
    key: "date",
    label: "Fecha",
    width: 128,
    kind: "date",
    fixed: true,
    value: (e) => e.date,
    toPatch: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? { date: v } : null),
    render: (e) => {
      const today = getTodayStr();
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
          isBruselas(e)
            ? "bg-rose-300 text-rose-950"
            : "bg-slate-300 text-slate-800"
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
  ...SLOTS.map((slot): Column => ({
    key: slot,
    label: SLOT_LABEL[slot],
    width: slot === "guide_lead_id" ? 180 : 160,
    kind: "guide",
    slot,
    value: (e) => slotGuide(e, slot)?.id ?? "",
  })),
  bruCol("visita", "Visita o tour", 200, "visitaOTour", (v) => ({
    visita_o_tour: v,
  })),
  bruCol("almuerzo", "Almuerzo", 150, "almuerzo", (v) => ({ almuerzo: v })),
  bruCol("cena", "Cena", 150, "cena", (v) => ({ cena: v })),
  bruCol("transporte", "Transporte", 150, "transporte", (v) => ({
    transporte: v,
  })),
  bruCol(
    "contactoTransporte",
    "Contacto transporte",
    160,
    "contactoTransporte",
    (v) => ({ contacto_transporte: v }),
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
      return (
        <Pill className={STATUS_STYLE[s] ?? "bg-zinc-200 text-zinc-700"}>
          {s}
        </Pill>
      );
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

// Las que se pueden ocultar (todas menos las fijas: Fecha y Tour).
export const HIDEABLE = COLUMNS.filter((c) => !c.fixed);
export const HIDEABLE_KEYS = new Set(HIDEABLE.map((c) => c.key));
