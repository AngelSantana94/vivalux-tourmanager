import { useId, useState, type PointerEvent as ReactPointerEvent } from "react";
import { colorForSeries, MONTHS_LONG, MONTHS_SHORT } from "../constants";
import { useGrow } from "../hooks/useGrow";
import { monotoneSegments, type Pt } from "../monotonePath";
import type { MonthlyData } from "../services/metrics.adapter";
import AnimatedNumber from "./AnimatedNumber";

// Gráfico de áreas suaves apiladas: tours por mes y operador.
export default function MonthlyChart({ data }: { data: MonthlyData }) {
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
