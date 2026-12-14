import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { CalendarView } from "./CalendarView";
import AddTourMenu from "./AddTourMenu";
import { useAuth } from "../login/AuthContext";

interface CalendarHeaderProps {
  headerLabel: string;
  view: CalendarView;
  onViewChange: (v: CalendarView) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onRefetch?: () => void;

  selectedSource?: string;
  onSourceChange?: (v: string) => void;

  showEmptyTgb?: boolean;
  onShowEmptyTgbChange?: (v: boolean) => void;

  cities: string[];
  selectedCity: string;
  onCityChange: (v: string) => void;

  providers: string[];
  selectedProvider: string;
  onProviderChange: (v: string) => void;

  operators: string[];
  selectedOperator: string;
  onOperatorChange: (v: string) => void;
}

const SOURCE_LABELS: Record<string, string> = {
  "": "source.all",
  external: "source.externalPlatforms",
  tgb: "source.tgb",
};

export default function CalendarHeader({
  headerLabel,
  view,
  onViewChange,
  onPrev,
  onNext,
  onToday,

  selectedSource = "",
  onSourceChange,

  showEmptyTgb = false,
  onShowEmptyTgbChange,

  cities,
  selectedCity,
  onCityChange,

  providers,
  selectedProvider,
  onProviderChange,

  operators,
  selectedOperator,
  onOperatorChange,
}: CalendarHeaderProps) {
  const { isAdmin } = useAuth();
  const { t } = useTranslation("calendarHeader");

  return (
    <div className="relative z-30 w-full px-4 py-3 bg-base-100 [html[data-theme='light']_&]:bg-white border-b border-base-content/10 flex items-center justify-between gap-3 flex-nowrap overflow-x-auto">
      {/* ================================================================
          BLOQUE IZQUIERDO
          ================================================================ */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onPrev}
          className="btn btn-outline btn-sm btn-square border-base-content/20"
          title={t("navigation.previous")}
        >
          <ChevronLeft size={16} />
        </button>

        <span className="text-[15px] font-bold text-base-content/80 min-w-[150px] text-center select-none whitespace-nowrap">
          {headerLabel}
        </span>

        <button
          type="button"
          onClick={onNext}
          className="btn btn-outline btn-sm btn-square border-base-content/20"
          title={t("navigation.next")}
        >
          <ChevronRight size={16} />
        </button>

        <button
          type="button"
          onClick={onToday}
          className="btn btn-outline btn-sm px-3 border-base-content/20 font-bold"
        >
          {t("navigation.today")}
        </button>

        {/* TOGGLE SEMANA / DÍA / MES */}
        <div className="join border border-base-content/15 rounded-lg overflow-hidden ml-1 shrink-0">
          <button
            type="button"
            onClick={() => onViewChange("week")}
            className={[
              "btn btn-sm join-item border-none px-3 font-semibold transition-colors",
              view === "week"
                ? "bg-base-content text-base-100 hover:bg-base-content/85"
                : "bg-base-200/50 text-base-content/50 hover:bg-base-300",
            ].join(" ")}
          >
            {t("view.week")}
          </button>

          <button
            type="button"
            onClick={() => onViewChange("day")}
            className={[
              "btn btn-sm join-item border-none px-3 font-semibold transition-colors",
              view === "day"
                ? "bg-base-content text-base-100 hover:bg-base-content/85"
                : "bg-base-200/50 text-base-content/50 hover:bg-base-300",
            ].join(" ")}
          >
            {t("view.day")}
          </button>

          <button
            type="button"
            onClick={() => onViewChange("month")}
            className={[
              "btn btn-sm join-item border-none px-3 font-semibold transition-colors",
              view === "month"
                ? "bg-base-content text-base-100 hover:bg-base-content/85"
                : "bg-base-200/50 text-base-content/50 hover:bg-base-300",
            ].join(" ")}
          >
            {t("view.month", "Mes")}
          </button>
        </div>
      </div>

      {/* ================================================================
          BLOQUE DERECHO
          IMPORTANTE:
          - flex-nowrap se mantiene
          - shrink-0 evita saltos
          - relative permite posicionar correctamente el menú
          ================================================================ */}
      <div className="relative z-40 flex items-center gap-2 flex-nowrap shrink-0">
        {/* ============================================================
            AÑADIR TOUR
            SOLO ADMIN
            ============================================================ */}
        {isAdmin && (
          <div className="relative z-50 shrink-0">
            <AddTourMenu />
          </div>
        )}

        {/* ============================================================
            FILTRO CIUDAD
            ============================================================ */}
        <div className="relative flex items-center h-8 gap-1 px-2.5 border border-base-content/20 rounded-lg bg-base-100 hover:bg-base-200 transition-colors select-none shrink-0">
          <span className="text-xs opacity-50 font-medium whitespace-nowrap">
            {t("filters.city")}
          </span>

          <select
            value={selectedCity}
            onChange={(e) => onCityChange(e.target.value)}
            className="text-xs font-bold bg-transparent outline-none cursor-pointer appearance-none pr-4 text-base-content max-w-[110px] truncate"
          >
            <option value="">{t("filters.allCities")}</option>

            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <ChevronDown
            size={12}
            className="absolute right-1.5 opacity-40 pointer-events-none"
          />
        </div>

        {/* ============================================================
            FILTRO PROVEEDOR
            ============================================================ */}
        <div className="relative flex items-center h-8 gap-1 px-2.5 border border-base-content/20 rounded-lg bg-base-100 hover:bg-base-200 transition-colors select-none shrink-0">
          <span className="text-xs opacity-50 font-medium whitespace-nowrap">
            {t("filters.provider")}
          </span>

          <select
            value={selectedProvider}
            onChange={(e) => onProviderChange(e.target.value)}
            className="text-xs font-bold bg-transparent outline-none cursor-pointer appearance-none pr-4 text-base-content max-w-[110px] truncate"
          >
            <option value="">{t("filters.allProviders")}</option>

            {providers.map((provider) => (
              <option key={provider} value={provider}>
                {provider}
              </option>
            ))}
          </select>

          <ChevronDown
            size={12}
            className="absolute right-1.5 opacity-40 pointer-events-none"
          />
        </div>

        {/* ============================================================
            FILTRO OPERADOR
            ============================================================ */}
        <div className="relative flex items-center h-8 gap-1 px-2.5 border border-base-content/20 rounded-lg bg-base-100 hover:bg-base-200 transition-colors select-none shrink-0">
          <span className="text-xs opacity-50 font-medium whitespace-nowrap">
            {t("filters.operator")}
          </span>

          <select
            value={selectedOperator}
            onChange={(e) => onOperatorChange(e.target.value)}
            className="text-xs font-bold bg-transparent outline-none cursor-pointer appearance-none pr-4 text-base-content max-w-[110px] truncate"
          >
            <option value="">{t("filters.allOperators")}</option>

            {operators.map((operator) => (
              <option key={operator} value={operator}>
                {operator}
              </option>
            ))}
          </select>

          <ChevronDown
            size={12}
            className="absolute right-1.5 opacity-40 pointer-events-none"
          />
        </div>

        {/* ============================================================
            FILTRO FUENTE
            ============================================================ */}
        {onSourceChange && (
          <div className="relative flex items-center h-8 gap-1 px-2.5 border border-base-content/20 rounded-lg bg-base-100 hover:bg-base-200 transition-colors select-none shrink-0">
            <span className="text-xs opacity-50 font-medium whitespace-nowrap">
              {t("filters.source")}
            </span>

            <select
              value={selectedSource}
              onChange={(e) => onSourceChange(e.target.value)}
              className="text-xs font-bold bg-transparent outline-none cursor-pointer appearance-none pr-4 text-base-content max-w-[100px] truncate"
            >
              {Object.entries(SOURCE_LABELS).map(([value, labelKey]) => (
                <option key={value || "all"} value={value}>
                  {t(labelKey)}
                </option>
              ))}
            </select>

            <ChevronDown
              size={12}
              className="absolute right-1.5 opacity-40 pointer-events-none"
            />
          </div>
        )}

        {/* ============================================================
            TGB VACÍOS
            ============================================================ */}
        {onShowEmptyTgbChange && (
          <label className="flex items-center h-8 gap-1.5 px-2.5 border border-base-content/20 rounded-lg bg-base-100 hover:bg-base-200 transition-colors cursor-pointer select-none text-xs font-medium shrink-0 whitespace-nowrap">
            <input
              type="checkbox"
              className="toggle toggle-xs"
              checked={showEmptyTgb}
              onChange={(e) => onShowEmptyTgbChange(e.target.checked)}
            />

            <span>{t("filters.emptyTgb")}</span>
          </label>
        )}
      </div>
    </div>
  );
}