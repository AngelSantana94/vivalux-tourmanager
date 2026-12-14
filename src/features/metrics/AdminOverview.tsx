import { useState } from "react";
import { Building2, Calendar, Compass, TrendingUp, Users } from "lucide-react";
import CollapsibleSection from "./components/CollapsibleSection";
import CountList from "./components/CountList";
import ErrorBlock from "./components/ErrorBlock";
import GuideRankList from "./components/GuideRankList";
import KPICard from "./components/KPICard";
import LoadingBlock from "./components/LoadingBlock";
import MonthlyChart from "./components/MonthlyChart";
import { MONTHS_LONG, MONTHS_SHORT } from "./constants";
import { useAsyncData } from "./hooks/useAsyncData";
import { fetchAdminMetrics } from "./services/metrics.adapter";
import type { GuideCountRow } from "./services/metrics.adapter";

// ─── TOURS POR GUÍA, CON SELECTOR DE MES ──────────────────────────────────────
// `sel` = mes (0-11) o null para ver el año completo. Por defecto: el mes
// actual si se mira el año en curso, y diciembre si es un año pasado.
function GuidesByMonth({
  year,
  byGuide,
  byGuideByMonth,
}: {
  year: number;
  byGuide: GuideCountRow[];
  byGuideByMonth: GuideCountRow[][];
}) {
  const now = new Date();
  const [sel, setSel] = useState<number | null>(
    year === now.getFullYear() ? now.getMonth() : 11,
  );

  const rows = sel === null ? byGuide : (byGuideByMonth[sel] ?? []);
  const periodLabel =
    sel === null ? `Año ${year}` : `${MONTHS_LONG[sel]} ${year}`;

  const chipBase =
    "shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition-all active:scale-95";

  return (
    <div className="flex flex-col gap-4">
      {/* Selector de mes (se desliza en móvil) */}
      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1">
        {MONTHS_SHORT.map((label, m) => {
          const hasData = (byGuideByMonth[m]?.length ?? 0) > 0;
          const active = sel === m;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setSel(m)}
              aria-pressed={active}
              className={`${chipBase} ${
                active
                  ? "bg-slate-900 text-white shadow-md"
                  : hasData
                    ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    : "bg-slate-50 text-slate-300 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSel(null)}
          aria-pressed={sel === null}
          className={`${chipBase} ${
            sel === null
              ? "bg-violet-600 text-white shadow-md"
              : "bg-violet-50 text-violet-600 hover:bg-violet-100"
          }`}
        >
          Año
        </button>
      </div>

      {/* Resumen del periodo */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-black text-slate-900 capitalize">
          {periodLabel}
        </span>
        <span className="text-[11px] font-semibold rounded-full bg-violet-50 text-violet-600 px-2.5 py-1">
          {rows.length} {rows.length === 1 ? "guía" : "guías"} con tours
        </span>
      </div>

      {/* key: al cambiar de mes las barras vuelven a animarse desde 0 */}
      <GuideRankList
        key={sel ?? "year"}
        rows={rows}
        emptyText="Ningún guía hizo tours en este periodo."
        maxHeightClass="max-h-[28rem]"
      />
    </div>
  );
}

// Pestaña "General" (solo admin).
export default function AdminOverview({ year }: { year: number }) {
  const { data, error } = useAsyncData(
    () => fetchAdminMetrics(year),
    [year],
    "No se pudieron cargar las métricas.",
  );

  if (error) return <ErrorBlock message={error} />;
  if (!data) return <LoadingBlock />;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KPICard
          label={`Tours hechos ${data.year}`}
          value={data.totalTours}
          sub="este año"
          icon={Calendar}
          accent="#ff6b35"
        />
        <KPICard
          label="Proveedores"
          value={data.providersTotal}
          sub={`${data.providersWithTours} con tours`}
          icon={Compass}
          accent="#3b82f6"
          delay={80}
        />
        <KPICard
          label="Operadores"
          value={data.operatorsTotal}
          sub={`${data.operatorsWithTours} con tours`}
          icon={Building2}
          accent="#10b981"
          delay={160}
        />
        <KPICard
          label="Guías activos"
          value={data.guidesTotal}
          sub={`${data.byGuide.length} con tours`}
          icon={Users}
          accent="#8b5cf6"
          delay={240}
        />
      </div>

      <CollapsibleSection
        title="Tours por proveedor y operador"
        subtitle={`Ranking de ${data.year}`}
        icon={Compass}
        accent="#3b82f6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          <CountList
            title="Por proveedor"
            rows={data.byProvider}
            accent="#3b82f6"
          />
          <CountList
            title="Por operador"
            rows={data.byOperator}
            accent="#10b981"
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Tours por operador y mes"
        subtitle="Evolución mensual"
        icon={TrendingUp}
        accent="#ff6b35"
      >
        <MonthlyChart data={data.monthly} />
      </CollapsibleSection>

      <CollapsibleSection
        title="Tours por guía"
        subtitle="Elige el mes que quieras ver"
        icon={Users}
        accent="#8b5cf6"
      >
        <GuidesByMonth
          year={data.year}
          byGuide={data.byGuide}
          byGuideByMonth={data.byGuideByMonth}
        />
      </CollapsibleSection>
    </div>
  );
}
