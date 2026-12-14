import { useState } from "react";
import { Award, Compass, Mail, Phone, TrendingUp, Users } from "lucide-react";
import Avatar from "../../shared/ui/Avatar";
import Card from "../../shared/ui/Card";
import AnimatedNumber from "./components/AnimatedNumber";
import CollapsibleSection from "./components/CollapsibleSection";
import CountList from "./components/CountList";
import ErrorBlock from "./components/ErrorBlock";
import KPICard from "./components/KPICard";
import LoadingBlock from "./components/LoadingBlock";
import MonthlyChart from "./components/MonthlyChart";
import { MONTHS_LONG, MONTHS_SHORT } from "./constants";
import { useAsyncData } from "./hooks/useAsyncData";
import { fetchGuideMetrics } from "./services/metrics.adapter";
import type { GuideMetrics } from "./services/metrics.adapter";

// Contenido de la pestaña, ya con los datos cargados. Todo lo que cambia
// (contador, KPIs, rankings) depende del mes elegido arriba.
function GuideContent({ data }: { data: GuideMetrics }) {
  const { profile } = data;
  const now = new Date();

  // Mes inicial: el actual si se mira el año en curso; si es un año pasado,
  // su mejor mes (o diciembre si no hubo tours).
  const [sel, setSel] = useState<number>(
    data.year === now.getFullYear()
      ? now.getMonth()
      : (data.bestMonth?.month ?? 11),
  );

  const month = data.byMonth[sel];
  const monthName = MONTHS_LONG[sel];

  return (
    <div className="flex flex-col gap-4">
      {/* Perfil + contador del mes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
          {/* Foto de perfil; si no hay (o no carga), la inicial */}
          <Avatar profile={profile} size={112} />
          <div className="min-w-0 flex flex-col gap-1.5">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
              {profile.name}
            </h2>
            <p className="text-xs uppercase tracking-widest text-slate-400">
              Guía · {data.year}
            </p>
            <div className="flex flex-col gap-1 mt-1 text-sm text-slate-500 items-center sm:items-start">
              {profile.email && (
                <span className="flex items-center gap-2 min-w-0">
                  <Mail size={14} className="shrink-0 text-slate-400" />
                  <span className="truncate">{profile.email}</span>
                </span>
              )}
              {profile.phone && (
                <span className="flex items-center gap-2">
                  <Phone size={14} className="shrink-0 text-slate-400" />
                  {profile.phone}
                </span>
              )}
            </div>
          </div>
        </Card>

        {/* Único bloque de color fuerte: tours del mes elegido */}
        <div
          className="relative overflow-hidden rounded-3xl p-5 sm:p-6 flex flex-col justify-center gap-1 text-white shadow-lg shadow-orange-200/60"
          style={{ background: "linear-gradient(135deg, #ff6b35, #f59e0b)" }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-white/20 blur-2xl"
          />
          <span className="relative text-[11px] font-bold uppercase tracking-widest opacity-80">
            Tours en {monthName}
          </span>
          <span
            key={sel}
            className="relative text-5xl sm:text-6xl font-black leading-none tabular-nums"
          >
            <AnimatedNumber value={month.total} duration={1200} />
          </span>
          <span className="relative text-xs opacity-80">
            {month.total === 1 ? "tour hecho" : "tours hechos"}
          </span>
        </div>
      </div>

      {/* Selector de mes (se desliza en móvil) */}
      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1">
        {MONTHS_SHORT.map((label, m) => {
          const active = sel === m;
          const hasData = data.byMonth[m].total > 0;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setSel(m)}
              aria-pressed={active}
              className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition-all active:scale-95 ${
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
      </div>

      {/* key: al cambiar de mes los números vuelven a animarse desde 0 */}
      <div key={sel} className="grid grid-cols-2 gap-3 sm:gap-4">
        <KPICard
          label="Como guía lead"
          value={month.asLead}
          sub={`en ${monthName}`}
          icon={Award}
          accent="#8b5cf6"
        />
        <KPICard
          label="Como back-up"
          value={month.asBackup}
          sub={`en ${monthName}`}
          icon={Users}
          accent="#3b82f6"
          delay={80}
        />
      </div>

      <CollapsibleSection
        title="Tus tours por proveedor y operador"
        subtitle={`${monthName} ${data.year}`}
        icon={Compass}
        accent="#3b82f6"
      >
        <div
          key={sel}
          className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8"
        >
          <CountList
            title="Por proveedor"
            rows={month.byProvider}
            accent="#3b82f6"
            emptyText="No hiciste tours este mes."
          />
          <CountList
            title="Por operador"
            rows={month.byOperator}
            accent="#10b981"
            emptyText="No hiciste tours este mes."
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Tus tours por mes y operador"
        subtitle="Cómo se reparte tu actividad mes a mes"
        icon={TrendingUp}
        accent="#ff6b35"
      >
        <MonthlyChart data={data.monthly} />
      </CollapsibleSection>
    </div>
  );
}

// Pestaña "Mi actividad" (la ve el guía nada más entrar; el admin también).
export default function GuideOverview({
  guideId,
  year,
}: {
  guideId: string;
  year: number;
}) {
  const { data, error } = useAsyncData(
    () => fetchGuideMetrics(guideId, year),
    [guideId, year],
    "No se pudieron cargar tus métricas.",
  );

  if (error) return <ErrorBlock message={error} />;
  if (!data) return <LoadingBlock text="Cargando tus métricas..." />;

  return <GuideContent data={data} />;
}
