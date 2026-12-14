import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import {
  SectionCard,
  TD,
  TD_NUM,
  TH_LEFT,
  TH_RIGHT,
  THEAD_ROW,
  TR_BODY,
} from "../components/BillingBlocks";
import ProviderCharts from "../components/BillingCharts";
import { formatEuro, formatEuroOrDash } from "../../../shared/utils/format";
import type { ProviderGroup } from "./types";

interface Props {
  groups: ProviderGroup[];
  view: "table" | "chart";
  onChangeView: (view: "table" | "chart") => void;
}

// Tabla (o gráfico) proveedor → operador.
export default function AdminProviderSection({
  groups,
  view,
  onChangeView,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <SectionCard
      title={t("provider.title", {
        defaultValue: "Por proveedor y operador",
      })}
      action={
        <div className="join">
          {(["table", "chart"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={view === mode}
              onClick={() => onChangeView(mode)}
              className={`btn btn-xs join-item ${
                view === mode ? "btn-active" : ""
              }`}
            >
              {mode === "table"
                ? t("provider.viewTable", { defaultValue: "Tabla" })
                : t("provider.viewChart", { defaultValue: "Gráfico" })}
            </button>
          ))}
        </div>
      }
    >
      {view === "chart" ? (
        <ProviderCharts groups={groups} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={TH_LEFT}>
                  {t("provider.name", {
                    defaultValue: "Proveedor / Operador",
                  })}
                </th>
                <th className={TH_RIGHT}>
                  {t("operator.tours", { defaultValue: "Tours" })}
                </th>
                <th className={TH_RIGHT}>
                  {t("operator.amount", { defaultValue: "Importe" })}
                </th>
                <th className={TH_RIGHT}>
                  {t("operator.guideShare", {
                    defaultValue: "Parte guías",
                  })}
                </th>
                <th className={TH_RIGHT}>
                  {t("operator.commission", { defaultValue: "Comisión" })}
                </th>
                <th className={TH_RIGHT}>
                  {t("operator.collected", { defaultValue: "Cobrado" })}
                </th>
                <th className={TH_RIGHT}>
                  {t("operator.pending", { defaultValue: "Pendiente" })}
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Fragment key={group.key}>
                  {/* Cabecera del proveedor, con sus totales */}
                  <tr className="border-y border-base-content/10 bg-base-200/50 font-bold">
                    <td className={TD}>{group.name}</td>
                    <td className={TD_NUM}>{group.tours}</td>
                    <td className={TD_NUM}>{formatEuro(group.total)}</td>
                    <td className={TD_NUM}>{formatEuro(group.guide)}</td>
                    <td className={TD_NUM}>
                      {formatEuroOrDash(group.commission)}
                    </td>
                    <td className={`${TD_NUM} text-green-700`}>
                      {formatEuroOrDash(group.collected)}
                    </td>
                    <td
                      className={`${TD_NUM} ${
                        group.pending ? "text-amber-700" : ""
                      }`}
                    >
                      {formatEuroOrDash(group.pending)}
                    </td>
                  </tr>

                  {/* Sus operadores */}
                  {group.operators.map((op) => (
                    <tr key={op.key} className={TR_BODY}>
                      <td className={`${TD} pl-6 font-semibold sm:pl-8`}>
                        {op.name}
                      </td>
                      <td className={`${TD_NUM} text-base-content/70`}>
                        {op.tours}
                      </td>
                      <td className={`${TD_NUM} font-bold`}>
                        {formatEuro(op.total)}
                      </td>
                      <td className={`${TD_NUM} text-base-content/70`}>
                        {formatEuro(op.guide)}
                      </td>
                      <td className={`${TD_NUM} text-base-content/70`}>
                        {formatEuroOrDash(op.commission)}
                      </td>
                      <td className={`${TD_NUM} text-green-700`}>
                        {formatEuroOrDash(op.collected)}
                      </td>
                      <td
                        className={`${TD_NUM} ${
                          op.pending
                            ? "font-semibold text-amber-700"
                            : "text-base-content/70"
                        }`}
                      >
                        {formatEuroOrDash(op.pending)}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
