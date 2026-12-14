import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ChevronDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type {
  CountRow,
  GuideCountRow,
  GuideProfile,
  MonthlyData,
} from "./Services/Metrics.adapter";

// ─── CONSTANTES ───────────────────────────────────────────────────────────────
export const MONTHS_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];
export const MONTHS_LONG = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

// Paleta para operadores (y "Otros" al final en gris).
const SERIES_COLORS = [
  "#ff6b35",
  "#3b82f6",
  "#10b981",
  "#8b5cf6",
  "#f59e0b",
  "#ec4899",
];
const OTHERS_COLOR = "#cbd5e1";
export const colorForSeries = (index: number, key: string) =>
  key === "__others"
    ? OTHERS_COLOR
    : SERIES_COLORS[index % SERIES_COLORS.length];

// ─── ANIMACIÓN: de 0 al valor final ───────────────────────────────────────────
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Número que sube desde 0 hasta `target` (ease-out).
export function useCountUp(target: number, duration = 1300, delay = 0): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }
    let raf = 0;
    let timeout = 0;
    setValue(0);
    timeout = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setValue(Math.round(target * eased));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);

    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(raf);
    };
  }, [target, duration, delay]);

  return value;
}

// Devuelve false en el primer render y true justo después: sirve para que las
// barras (CSS transition) arranquen en 0 y crezcan hasta su tamaño real.
export function useGrow(): boolean {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setGrown(true));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, []);
  return grown;
}

export function AnimatedNumber({
  value,
  duration,
  delay,
}: {
  value: number;
  duration?: number;
  delay?: number;
}) {
  const n = useCountUp(value, duration, delay);
  return <>{n}</>;
}

// ─── TARJETA BASE (fondo blanco, esquinas grandes, sombra suave) ──────────────
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white border border-slate-100 rounded-3xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_30px_-14px_rgba(15,23,42,0.10)] ${className}`}
    >
      {children}
    </div>
  );
}

// ─── KPI ──────────────────────────────────────────────────────────────────────
export function KPICard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
  delay = 0,
}: {
  label: string;
  value: number;
  sub?: string;
  icon: LucideIcon;
  accent: string;
  delay?: number;
}) {
  return (
    <Card className="relative overflow-hidden p-4 sm:p-5 flex flex-col gap-4 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300">
      {/* Resplandor decorativo del color del KPI */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full opacity-[0.14] blur-2xl"
        style={{ background: accent }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 leading-tight">
          {label}
        </span>
        <div
          className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center text-white"
          style={{
            background: `linear-gradient(135deg, ${accent}, ${accent}cc)`,
            boxShadow: `0 8px 18px -8px ${accent}`,
          }}
        >
          <Icon size={18} />
        </div>
      </div>

      <div className="relative flex items-end gap-2 flex-wrap">
        <span className="text-4xl font-black leading-none text-slate-900 tabular-nums tracking-tight">
          <AnimatedNumber value={value} delay={delay} />
        </span>
        {sub && (
          <span
            className="text-[11px] font-semibold rounded-full px-2 py-0.5 mb-0.5"
            style={{ background: `${accent}14`, color: accent }}
          >
            {sub}
          </span>
        )}
      </div>
    </Card>
  );
}

// ─── SECCIÓN PLEGABLE (con flecha en círculo) ─────────────────────────────────
export function CollapsibleSection({
  title,
  subtitle,
  icon: Icon,
  accent = "#64748b",
  defaultOpen = true,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  accent?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="group w-full flex items-center gap-3 px-4 sm:px-5 py-4 text-left hover:bg-slate-50/70 active:bg-slate-50 transition-colors"
      >
        {Icon && (
          <div
            className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center"
            style={{ background: `${accent}18`, color: accent }}
          >
            <Icon size={18} />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <h2 className="text-[13px] font-extrabold uppercase tracking-[0.12em] text-slate-700 truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
        <span
          className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center transition-all duration-300 ${
            open
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
          }`}
        >
          <ChevronDown
            size={16}
            className={`transition-transform duration-300 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>
      <div
        className={`grid transition-all duration-300 ease-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-4 sm:px-5 pb-5 pt-1">{children}</div>
        </div>
      </div>
    </Card>
  );
}

// ─── RANKING HORIZONTAL (proveedor / operador / guías) ────────────────────────
export function CountList({
  title,
  rows,
  accent,
  emptyText = "Todavía no hay tours hechos.",
  maxHeightClass = "max-h-80",
}: {
  title?: string;
  rows: CountRow[];
  accent: string;
  emptyText?: string;
  maxHeightClass?: string;
}) {
  const grown = useGrow();
  const max = rows[0]?.tours || 1;

  return (
    <div className="min-w-0">
      {title && (
        <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 mb-3">
          {title}
        </h3>
      )}
      {rows.length === 0 ? (
        <p className="text-xs text-slate-400">{emptyText}</p>
      ) : (
        <div
          className={`flex flex-col gap-3.5 ${maxHeightClass} overflow-y-auto pr-1`}
        >
          {rows.map((row, i) => (
            <div key={row.key} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-5 h-5 shrink-0 rounded-md flex items-center justify-center text-[10px] font-black tabular-nums"
                    style={
                      i < 3
                        ? { background: `${accent}1f`, color: accent }
                        : { background: "#f1f5f9", color: "#94a3b8" }
                    }
                  >
                    {i + 1}
                  </span>
                  <span className="text-[13px] font-medium truncate text-slate-700">
                    {row.name}
                  </span>
                </div>
                <span className="text-xs font-bold shrink-0 text-slate-900 tabular-nums">
                  <AnimatedNumber
                    value={row.tours}
                    delay={Math.min(i, 10) * 40}
                  />{" "}
                  <span className="font-medium text-slate-400">
                    {row.tours === 1 ? "tour" : "tours"}
                  </span>
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: grown
                      ? `${Math.max(3, Math.round((row.tours / max) * 100))}%`
                      : "0%",
                    background: `linear-gradient(90deg, ${accent}, ${accent}b3)`,
                    transition: `width 1200ms cubic-bezier(0.22, 1, 0.36, 1) ${
                      Math.min(i, 10) * 40
                    }ms`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── RANKING DE GUÍAS: BARRA EN 4 TRAMOS (lead + back-up 1, 2 y 3) ────────────
// Paleta fría y armónica: violeta (lead) → azul → turquesa, y un gris suave
// para el back-up 3 (el de menos peso), de modo que la barra se lee de más a
// menos importante sin chocar con el resto del panel.
export const GUIDE_SLOTS = [
  { key: "lead", label: "Lead", color: "#7c3aed" },
  { key: "backup1", label: "Back-up 1", color: "#3b82f6" },
  { key: "backup2", label: "Back-up 2", color: "#14b8a6" },
  { key: "backup3", label: "Back-up 3", color: "#cbd5e1" },
] as const;

export function GuideRankList({
  rows,
  emptyText = "Todavía no hay tours hechos.",
  maxHeightClass = "max-h-80",
}: {
  rows: GuideCountRow[];
  emptyText?: string;
  maxHeightClass?: string;
}) {
  const grown = useGrow();
  const max = rows[0]?.tours || 1;

  if (rows.length === 0) {
    return <p className="text-xs text-slate-400">{emptyText}</p>;
  }

  return (
    <div className="min-w-0 flex flex-col gap-3">
      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {GUIDE_SLOTS.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: s.color }}
            />
            <span className="text-[11px] text-slate-500">{s.label}</span>
          </div>
        ))}
      </div>

      <div
        className={`flex flex-col gap-4 ${maxHeightClass} overflow-y-auto pr-1`}
      >
        {rows.map((row, i) => (
          <div key={row.key} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {/* Foto del guía; si no tiene, su inicial. El puesto del
                    ranking va en una pequeña insignia sobre la esquina. */}
                <div className="relative shrink-0">
                  <Avatar
                    profile={{ name: row.name, photoUrl: row.photoUrl }}
                    size={32}
                    compact
                  />
                  <span
                    className="absolute -bottom-1 -right-1 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center text-[9px] font-black tabular-nums ring-2 ring-white"
                    style={
                      i < 3
                        ? { background: "#7c3aed", color: "#fff" }
                        : { background: "#e2e8f0", color: "#64748b" }
                    }
                  >
                    {i + 1}
                  </span>
                </div>
                <span className="text-[13px] font-medium truncate text-slate-700">
                  {row.name}
                </span>
              </div>
              <span className="text-xs font-bold shrink-0 text-slate-900 tabular-nums">
                <AnimatedNumber
                  value={row.tours}
                  delay={Math.min(i, 10) * 40}
                />{" "}
                <span className="font-medium text-slate-400">
                  {row.tours === 1 ? "tour" : "tours"}
                </span>
              </span>
            </div>

            {/* Barra en tramos: el ancho total es proporcional a los tours y
                cada tramo, a lo que hizo en cada puesto */}
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full overflow-hidden flex"
                style={{
                  width: grown
                    ? `${Math.max(3, Math.round((row.tours / max) * 100))}%`
                    : "0%",
                  transition: `width 1200ms cubic-bezier(0.22, 1, 0.36, 1) ${
                    Math.min(i, 10) * 40
                  }ms`,
                }}
              >
                {GUIDE_SLOTS.filter((s) => row[s.key] > 0).map((s) => (
                  <div
                    key={s.key}
                    title={`${s.label}: ${row[s.key]}`}
                    className="h-full border-r-2 border-white last:border-r-0"
                    style={{
                      flexGrow: row[s.key],
                      flexBasis: 0,
                      background: s.color,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Desglose legible también en móvil (solo puestos con tours) */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-10">
              {GUIDE_SLOTS.filter((s) => row[s.key] > 0).map((s) => (
                <span
                  key={s.key}
                  className="inline-flex items-center gap-1 text-[10px] text-slate-400 tabular-nums"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: s.color }}
                  />
                  {s.label} <b className="text-slate-500">{row[s.key]}</b>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── CURVA SUAVE (cúbica monótona: no "rebasa" ni baja de 0) ──────────────────
type Pt = [number, number];

function monotoneSegments(pts: Pt[]): string {
  const n = pts.length;
  if (n < 2) return "";

  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    slopes.push(dx === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx);
  }

  const t: number[] = new Array(n).fill(0);
  t[0] = slopes[0];
  t[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const a = slopes[i - 1];
    const b = slopes[i];
    t[i] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }

  let d = "";
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = (x1 - x0) / 3;
    d += ` C${x0 + dx},${y0 + t[i] * dx} ${x1 - dx},${y1 - t[i + 1] * dx} ${x1},${y1}`;
  }
  return d;
}

// ─── GRÁFICO DE ÁREAS SUAVES APILADAS: TOURS POR MES Y OPERADOR ───────────────
export function MonthlyChart({ data }: { data: MonthlyData }) {
  const grown = useGrow();
  const uid = useId().replace(/:/g, "");
  const [active, setActive] = useState<number | null>(null);

  const N = data.months.length;
  const empty = data.months.every((m) => m.total === 0);

  if (empty || N < 2) {
    return (
      <p className="text-xs text-slate-400">
        Todavía no hay tours hechos este año.
      </p>
    );
  }

  const W = 600;
  const H = 220;
  const TOP_PAD = 10;
  const maxTotal = Math.max(1, ...data.months.map((m) => m.total));
  const yMax = Math.max(4, Math.ceil(maxTotal / 4) * 4);
  const GRID_STEPS = 4;

  const xAt = (i: number) => (i / (N - 1)) * W;
  const yAt = (v: number) => H - (v / yMax) * (H - TOP_PAD);

  // Valores acumulados por serie y mes (la primera serie queda abajo).
  const cum: number[][] = [];
  data.series.forEach((s, si) => {
    cum.push(
      data.months.map((m, mi) => {
        const own = m.segments.find((seg) => seg.key === s.key)?.tours ?? 0;
        return own + (si > 0 ? cum[si - 1][mi] : 0);
      }),
    );
  });

  const layers = data.series
    .map((s, si) => {
      const pts: Pt[] = cum[si].map((v, mi) => [xAt(mi), yAt(v)]);
      const seg = monotoneSegments(pts);
      return {
        key: s.key,
        color: colorForSeries(si, s.key),
        line: `M${pts[0][0]},${pts[0][1]}${seg}`,
        area: `M${pts[0][0]},${pts[0][1]}${seg} L${W},${H} L0,${H} Z`,
      };
    })
    // Se pinta primero la capa más alta y encima las de abajo.
    .reverse();

  const total = data.months.reduce((acc, m) => acc + m.total, 0);
  const best = data.months.reduce(
    (b, m) => (m.total > b.total ? m : b),
    data.months[0],
  );

  function handlePointer(e: ReactPointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - r.left) / r.width;
    setActive(Math.min(N - 1, Math.max(0, Math.round(ratio * (N - 1)))));
  }

  const activeMonth = active !== null ? data.months[active] : null;
  const leftPct = (i: number) => (i / (N - 1)) * 100;
  const tooltipShift =
    active === null
      ? "-50%"
      : active <= 1
        ? "0%"
        : active >= N - 2
          ? "-100%"
          : "-50%";

  return (
    <div className="flex flex-col gap-4">
      {/* Resumen */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white text-[11px] font-bold px-3 py-1.5">
          <AnimatedNumber value={total} /> tours en el año
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold px-3 py-1.5">
          Mes más fuerte:
          <b className="text-slate-900">
            {MONTHS_LONG[best.month]} ({best.total})
          </b>
        </span>
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {data.series.map((s, i) => (
          <div key={s.key} className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: colorForSeries(i, s.key) }}
            />
            <span className="text-[11px] text-slate-500 truncate max-w-[9rem]">
              {s.name}
            </span>
          </div>
        ))}
      </div>

      {/* Gráfica */}
      <div className="flex gap-2">
        {/* Eje Y */}
        <div className="relative w-6 shrink-0" style={{ height: H }}>
          {Array.from({ length: GRID_STEPS + 1 }, (_, k) => {
            const v = (yMax / GRID_STEPS) * k;
            return (
              <span
                key={k}
                className="absolute right-0 -translate-y-1/2 text-[10px] text-slate-300 tabular-nums"
                style={{ top: yAt(v) }}
              >
                {Math.round(v)}
              </span>
            );
          })}
        </div>

        <div className="flex-1 min-w-0 flex flex-col">
          <div
            className="relative select-none"
            style={{ height: H, touchAction: "pan-y" }}
            onPointerMove={handlePointer}
            onPointerDown={handlePointer}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setActive(null);
            }}
          >
            {/* Áreas (se descubren de izquierda a derecha al entrar) */}
            <div
              className="absolute inset-0"
              style={{
                clipPath: grown ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
                transition: "clip-path 1500ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <svg
                viewBox={`0 0 ${W} ${H}`}
                preserveAspectRatio="none"
                className="w-full h-full overflow-visible"
              >
                <defs>
                  {layers.map((l) => (
                    <linearGradient
                      key={l.key}
                      id={`${uid}-${l.key}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={l.color} stopOpacity="1" />
                      <stop
                        offset="100%"
                        stopColor={l.color}
                        stopOpacity="0.78"
                      />
                    </linearGradient>
                  ))}
                </defs>

                {/* Rejilla */}
                {Array.from({ length: GRID_STEPS + 1 }, (_, k) => (
                  <line
                    key={k}
                    x1={0}
                    x2={W}
                    y1={yAt((yMax / GRID_STEPS) * k)}
                    y2={yAt((yMax / GRID_STEPS) * k)}
                    stroke="#e2e8f0"
                    strokeDasharray={k === 0 ? undefined : "3 5"}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}

                {layers.map((l) => (
                  <g key={l.key}>
                    <path d={l.area} fill={`url(#${uid}-${l.key})`} />
                    <path
                      d={l.line}
                      fill="none"
                      stroke="#fff"
                      strokeWidth={2}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                ))}
              </svg>
            </div>

            {/* Guía vertical + punto + tooltip del mes activo */}
            {activeMonth && active !== null && (
              <>
                <div
                  className="absolute top-0 bottom-0 w-px bg-slate-900/15 pointer-events-none"
                  style={{ left: `${leftPct(active)}%` }}
                />
                <div
                  className="absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white border-[3px] border-slate-900 shadow pointer-events-none"
                  style={{
                    left: `${leftPct(active)}%`,
                    top: yAt(activeMonth.total),
                  }}
                />
                <div
                  className="absolute top-1 z-10 pointer-events-none min-w-[8.5rem] max-w-[13rem] rounded-2xl bg-slate-900 text-white shadow-xl px-3 py-2.5"
                  style={{
                    left: `${leftPct(active)}%`,
                    transform: `translateX(${tooltipShift})`,
                  }}
                >
                  <div className="flex items-baseline justify-between gap-3 mb-1.5">
                    <span className="text-[11px] font-bold capitalize text-white/70">
                      {MONTHS_LONG[activeMonth.month]}
                    </span>
                    <span className="text-sm font-black tabular-nums">
                      {activeMonth.total}
                    </span>
                  </div>
                  {activeMonth.segments.length === 0 ? (
                    <span className="text-[11px] text-white/50">Sin tours</span>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {activeMonth.segments.map((seg) => {
                        const idx = data.series.findIndex(
                          (s) => s.key === seg.key,
                        );
                        return (
                          <div
                            key={seg.key}
                            className="flex items-center justify-between gap-3 text-[11px]"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  background: colorForSeries(idx, seg.key),
                                }}
                              />
                              <span className="truncate text-white/85">
                                {seg.name}
                              </span>
                            </span>
                            <b className="tabular-nums">{seg.tours}</b>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Meses */}
          <div className="relative h-6 mt-1.5">
            {data.months.map((m, i) => (
              <span
                key={m.month}
                className={`absolute text-[10px] sm:text-[11px] uppercase font-semibold transition-colors ${
                  i % 2 === 1 ? "hidden sm:block" : ""
                } ${active === i ? "text-slate-900" : "text-slate-400"}`}
                style={{
                  left: `${leftPct(i)}%`,
                  transform: `translateX(${i === 0 ? "0%" : i === N - 1 ? "-100%" : "-50%"})`,
                }}
              >
                {MONTHS_SHORT[m.month]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── AVATAR (foto o inicial) ──────────────────────────────────────────────────
export function Avatar({
  profile,
  size = 96,
  compact = false,
}: {
  profile: Pick<GuideProfile, "name" | "photoUrl">;
  size?: number;
  // compact: sin aro ni sombra, para usarlo pequeño dentro de listas.
  compact?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  // Si cambia la foto, se vuelve a intentar cargarla.
  useEffect(() => {
    setBroken(false);
  }, [profile.photoUrl]);
  const initial = profile.name.trim().charAt(0).toUpperCase() || "?";
  const showPhoto = profile.photoUrl && !broken;

  return (
    <div
      className={`rounded-full overflow-hidden flex items-center justify-center shrink-0 text-white font-black ${
        compact ? "" : "shadow-lg ring-4 ring-white"
      }`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: "linear-gradient(135deg, #ff6b35, #f59e0b)",
      }}
    >
      {showPhoto ? (
        <img
          src={profile.photoUrl!}
          alt={profile.name}
          className="w-full h-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        initial
      )}
    </div>
  );
}

// ─── ESTADOS DE CARGA / ERROR ─────────────────────────────────────────────────
export function LoadingBlock({
  text = "Cargando métricas...",
}: {
  text?: string;
}) {
  return (
    <div className="flex items-center justify-center h-40 gap-3 text-slate-400">
      <span className="loading loading-spinner loading-sm" />
      <span className="text-sm">{text}</span>
    </div>
  );
}

export function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-40 px-4">
      <span className="text-sm text-error text-center">{message}</span>
    </div>
  );
}

// Hook para cargar datos con cancelación y recarga al cambiar las dependencias.
export function useAsyncData<T>(
  loader: () => Promise<T>,
  deps: unknown[],
  errorFallback: string,
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);

    loaderRef
      .current()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        console.error(errorFallback, err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : errorFallback);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error };
}
