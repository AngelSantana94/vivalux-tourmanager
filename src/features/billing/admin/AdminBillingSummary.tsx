import { AlertTriangle, Calendar, Euro, Users, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { KPICard } from "../components/BillingBlocks";
import { formatEuro } from "../../../shared/utils/format";

interface Props {
  actionError: string | null;
  radiosFailed: boolean;
  totals: {
    tours: number;
    total: number;
    guide: number;
    commission: number;
    unrated: number;
  };
  unrated: [string, number][];
}

// Avisos (error de cobro, radios, tours sin tarifa) y los 4 KPIs de arriba.
export default function AdminBillingSummary({
  actionError,
  radiosFailed,
  totals,
  unrated,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <>
      {/* Error al marcar un cobro */}
      {actionError && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-300/60 bg-red-50 px-4 py-3 text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 break-words text-sm">{actionError}</p>
        </div>
      )}

      {/* Las radios no se pudieron leer */}
      {radiosFailed && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 break-words text-sm">
            {t("warnings.radiosFailed", {
              defaultValue:
                "No se pudieron cargar las radios del mes: los importes que ves no las incluyen.",
            })}
          </p>
        </div>
      )}

      {/* Tours sin tarifa */}
      {totals.unrated > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">
              {t("warnings.unrated", {
                n: totals.unrated,
                defaultValue: "{{n}} tours sin tarifa",
              })}
            </p>
            <p className="mt-0.5 break-words text-xs opacity-80">
              {unrated
                .slice(0, 6)
                .map(([label, n]) => `${label} (${n})`)
                .join(" · ")}
              {unrated.length > 6 ? " …" : ""}
            </p>
            <p className="mt-1 text-xs opacity-70">
              {t("warnings.unratedHelp", {
                defaultValue:
                  "No cuentan en los importes. Revisa el nombre del operador o el tipo de tour.",
              })}
            </p>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KPICard
          label={t("kpis.toursCompleted")}
          value={totals.tours}
          icon={Calendar}
        />
        <KPICard
          label={t("kpis.totalAmount", { defaultValue: "Importe total" })}
          value={formatEuro(totals.total)}
          sub={t("kpis.totalAmountHint", {
            defaultValue: "Efectivo y facturas",
          })}
          icon={Euro}
        />
        <KPICard
          label={t("kpis.guideShare", { defaultValue: "Parte de los guías" })}
          value={formatEuro(totals.guide)}
          sub={t("kpis.guideShareHint", {
            defaultValue: "Lo que recibe cada guía",
          })}
          icon={Users}
        />
        <KPICard
          label={t("kpis.commission", { defaultValue: "Comisión" })}
          value={formatEuro(totals.commission)}
          sub={t("kpis.commissionHint", {
            defaultValue: "A entregar por los guías en efectivo",
          })}
          icon={Wallet}
        />
      </div>
    </>
  );
}
