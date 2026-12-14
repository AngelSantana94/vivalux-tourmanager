import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  UserRound,
} from "lucide-react";
import AdminOverview from "./AdminOverview";
import ErrorBlock from "./components/ErrorBlock";
import LoadingBlock from "./components/LoadingBlock";
import GuideOverview from "./GuideOverview";
import { useAsyncData } from "./hooks/useAsyncData";
import { fetchMetricsViewer } from "./services/metrics.adapter";

type Tab = "general" | "guide";

// MetricsView decide qué ve cada rol y aloja las pestañas y el selector de año.
// Las métricas viven en AdminOverview (General) y GuideOverview (Guía).
export default function MetricsView() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [tab, setTab] = useState<Tab>("general");

  const { data: viewer, error } = useAsyncData(
    fetchMetricsViewer,
    [],
    "No se pudo cargar tu perfil.",
  );

  if (error) return <ErrorBlock message={error} />;
  if (!viewer) return <LoadingBlock text="Cargando..." />;

  // Un guía (no admin) solo ve su panel; el admin ve ambas pestañas.
  const activeTab: Tab = viewer.isAdmin ? tab : "guide";

  return (
    <div className="flex flex-col gap-5 pb-8 bg-base-100 rounded-3xl p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Métricas
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {activeTab === "general"
              ? "Visión general"
              : "Tu actividad como guía"}
          </p>
        </div>

        {/* Selector de año */}
        <div className="inline-flex items-center self-start sm:self-auto gap-1 bg-base-100 border border-slate-100 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-white hover:shadow-sm transition"
            aria-label="Año anterior"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="px-2 text-sm font-bold text-slate-800 tabular-nums min-w-[3.5rem] text-center">
            {year}
          </span>
          <button
            type="button"
            onClick={() => setYear((y) => Math.min(currentYear, y + 1))}
            disabled={year >= currentYear}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-white hover:shadow-sm transition disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:shadow-none"
            aria-label="Año siguiente"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Pestañas (solo admin) */}
      {viewer.isAdmin && (
        <div className="inline-flex self-start gap-1 bg-base-100 border-slate-100 rounded-xl p-1">
          <TabButton
            active={activeTab === "general"}
            onClick={() => setTab("general")}
            icon={LayoutDashboard}
            label="General"
          />
          <TabButton
            active={activeTab === "guide"}
            onClick={() => setTab("guide")}
            icon={UserRound}
            label="Mi actividad"
          />
        </div>
      )}

      {/* key = pestaña + año: al cambiar, se remonta y las animaciones vuelven a empezar desde 0 */}
      {activeTab === "general" ? (
        <AdminOverview key={`general-${year}`} year={year} />
      ) : viewer.guideId ? (
        <GuideOverview
          key={`guide-${year}`}
          guideId={viewer.guideId}
          year={year}
        />
      ) : (
        <ErrorBlock message="No se encontró tu perfil de guía." />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof LayoutDashboard;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
        active
          ? "bg-white text-slate-900 shadow-sm"
          : "text-slate-400 hover:text-slate-600"
      }`}
    >
      <Icon size={15} />
      {label}
    </button>
  );
}
