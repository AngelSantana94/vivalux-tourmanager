import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatEuro, formatEuroOrDash } from "../../../shared/utils/format";

// Gráficos de "Por proveedor y operador". Sin librerías: barras con divs y
// la rueda con SVG. Lee los mismos datos que la tabla (nada hardcodeado).

interface Item {
  key: string;
  name: string;
  tours: number;
  total: number;
  commission: number | null;
}

export interface ChartGroup extends Item {
  operators: Item[];
}

type Metric = "total" | "tours" | "commission";

const PALETTE = [
  "#2563eb", // azul
  "#f59e0b", // ámbar
  "#10b981", // verde
  "#ef4444", // rojo
  "#8b5cf6", // violeta
  "#06b6d4", // cian
];
const OTHER_COLOR = "#9ca3af";
const MAX_SLICES = 6; // más de 7 elementos → 6 + "Otros"

const valueOf = (i: Item, m: Metric): number =>
  m === "tours" ? i.tours : m === "total" ? i.total : (i.commission ?? 0);

const formatValue = (i: Item, m: Metric): string =>
  m === "tours"
    ? String(i.tours)
    : m === "total"
      ? formatEuro(i.total)
      : formatEuroOrDash(i.commission);

const colorOf = (index: number) =>
  index < MAX_SLICES ? PALETTE[index] : OTHER_COLOR;

// ─── RUEDA ────────────────────────────────────────────────────────────────────
function Pie({
  slices,
  total,
}: {
  slices: { label: string; value: number; color: string }[];
  total: number;
}) {
  const R = 46;
  const C = 50;
  let angle = -Math.PI / 2;

  const paths = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const sweep = (s.value / total) * Math.PI * 2;
      const start = angle;
      angle += sweep;
      return { ...s, start, end: angle, sweep };
    });

  const pt = (a: number) => [C + R * Math.cos(a), C + R * Math.sin(a)];

  return (
    <svg viewBox="0 0 100 100" className="h-36 w-36 shrink-0" role="img">
      {paths.length === 1 ? (
        <circle cx={C} cy={C} r={R} fill={paths[0].color}>
          <title>{`${paths[0].label}: 100%`}</title>
        </circle>
      ) : (
        paths.map((p) => {
          const [x1, y1] = pt(p.start);
          const [x2, y2] = pt(p.end);
          const large = p.sweep > Math.PI ? 1 : 0;
          return (
            <path
              key={p.label}
              d={`M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`}
              fill={p.color}
              stroke="white"
              strokeWidth="0.6"
            >
              <title>{`${p.label}: ${Math.round((p.value / total) * 100)}%`}</title>
            </path>
          );
        })
      )}
    </svg>
  );
}

// ─── BLOQUE: barras + rueda de una lista de elementos ─────────────────────────
function ChartBlock({
  title,
  subtitle,
  items,
  metric,
}: {
  title: string;
  subtitle?: string;
  items: Item[];
  metric: Metric;
}) {
  const { t } = useTranslation("billing");

  const sorted = [...items].sort(
    (a, b) =>
      valueOf(b, metric) - valueOf(a, metric) ||
      b.tours - a.tours ||
      a.name.localeCompare(b.name, "es"),
  );
  const total = sorted.reduce((s, i) => s + valueOf(i, metric), 0);
  const max = sorted.length ? valueOf(sorted[0], metric) : 0;

  const slices =
    sorted.length > MAX_SLICES + 1
      ? [
          ...sorted.slice(0, MAX_SLICES).map((i, idx) => ({
            label: i.name,
            value: valueOf(i, metric),
            color: colorOf(idx),
          })),
          {
            label: t("provider.others", { defaultValue: "Otros" }),
            value: sorted
              .slice(MAX_SLICES)
              .reduce((s, i) => s + valueOf(i, metric), 0),
            color: OTHER_COLOR,
          },
        ]
      : sorted.map((i, idx) => ({
          label: i.name,
          value: valueOf(i, metric),
          color: colorOf(idx),
        }));

  // Con más de 7 elementos, del 7.º en adelante todos van en gris ("Otros").
  const barColor = (idx: number) =>
    sorted.length > MAX_SLICES + 1
      ? colorOf(idx)
      : PALETTE[idx % PALETTE.length];

  return (
    <div className="px-4 py-4 sm:px-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-bold">{title}</h3>
        {subtitle && (
          <span className="text-xs text-base-content/50">{subtitle}</span>
        )}
      </div>

      {total <= 0 ? (
        <p className="py-4 text-center text-xs text-base-content/40">
          {t("provider.noChartData", { defaultValue: "Sin datos que mostrar" })}
        </p>
      ) : (
        <div className="flex flex-col items-center gap-5 md:flex-row md:items-center">
          {/* Barras */}
          <ul className="w-full min-w-0 flex-1 space-y-1.5">
            {sorted.map((item, idx) => {
              const v = valueOf(item, metric);
              const width = max > 0 ? (v / max) * 100 : 0;
              return (
                <li key={item.key} className="flex items-center gap-2 text-xs">
                  <span
                    className="w-28 shrink-0 truncate font-semibold sm:w-36"
                    title={item.name}
                  >
                    {item.name}
                  </span>
                  <div className="h-4 min-w-0 flex-1 rounded bg-base-content/5">
                    <div
                      className="h-full rounded"
                      style={{
                        width: `${width}%`,
                        minWidth: v > 0 ? 2 : 0,
                        backgroundColor: barColor(idx),
                      }}
                    />
                  </div>
                  <span className="w-28 shrink-0 text-right tabular-nums">
                    {formatValue(item, metric)}
                    <span className="ml-1 text-base-content/40">
                      {Math.round((v / total) * 100)}%
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Rueda */}
          <Pie slices={slices} total={total} />
        </div>
      )}
    </div>
  );
}

// ─── VISTA COMPLETA ───────────────────────────────────────────────────────────
export default function ProviderCharts({ groups }: { groups: ChartGroup[] }) {
  const { t } = useTranslation("billing");
  const [metric, setMetric] = useState<Metric>("total");

  const metrics: { id: Metric; label: string }[] = [
    { id: "total", label: t("operator.amount", { defaultValue: "Importe" }) },
    { id: "tours", label: t("operator.tours", { defaultValue: "Tours" }) },
    {
      id: "commission",
      label: t("operator.commission", { defaultValue: "Comisión" }),
    },
  ];

  return (
    <div className="divide-y divide-base-content/10">
      <div className="flex justify-end px-4 py-3 sm:px-6">
        <div className="join">
          {metrics.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={metric === m.id}
              onClick={() => setMetric(m.id)}
              className={`btn btn-xs join-item ${
                metric === m.id ? "btn-active" : ""
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Resumen por proveedor (solo si hay más de uno) */}
      {groups.length > 1 && (
        <ChartBlock
          title={t("provider.overview", {
            defaultValue: "Total por proveedor",
          })}
          items={groups}
          metric={metric}
        />
      )}

      {/* Un bloque por proveedor, con todos sus operadores */}
      {groups.map((g) => (
        <ChartBlock
          key={g.key}
          title={g.name}
          subtitle={`${g.tours} tours · ${formatEuro(g.total)}`}
          items={g.operators}
          metric={metric}
        />
      ))}
    </div>
  );
}
