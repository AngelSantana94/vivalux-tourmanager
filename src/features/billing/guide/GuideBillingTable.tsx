import { Fragment } from "react";
import { ChevronRight, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  SectionCard,
  TD,
  TD_NUM,
  TH_LEFT,
  TH_RIGHT,
  THEAD_ROW,
  TR_TOTAL,
} from "../components/BillingBlocks";
import { formatEuro } from "../../../shared/utils/format";
import type { BillingExtra } from "../services/billingExtra.adapter";
import type { Item, PaymentFilter, Row } from "./types";
import GuideBillingFilters from "./GuideBillingFilters";
import { GuideExtraRow, GuideTourRow } from "./GuideBillingRows";

interface Props {
  items: Item[];
  tableTotals: { n: number; extras: number; share: number; deliver: number };
  childrenBySlot: Map<string, Row[]>;
  expanded: Set<string>;
  paid: Set<string>;
  paymentsFailed: boolean;
  extrasFailed: boolean;
  isEmptyData: boolean;
  filtersActive: boolean;
  payment: PaymentFilter;
  provider: string;
  providers: string[];
  onToggle: (key: string) => void;
  onPickTour: (slot: string, tourId: string) => void;
  onResetSlot: (slot: string) => void;
  onPaymentChange: (value: PaymentFilter) => void;
  onProviderChange: (value: string) => void;
  onAdd: () => void;
  onRemoveExtra: (extra: BillingExtra) => void;
}

// Tabla de detalle del guía: tours (con sus filas "ya contadas" desplegables)
// y cobros extra.
export default function GuideBillingTable({
  items,
  tableTotals,
  childrenBySlot,
  expanded,
  paid,
  paymentsFailed,
  extrasFailed,
  isEmptyData,
  filtersActive,
  payment,
  provider,
  providers,
  onToggle,
  onPickTour,
  onResetSlot,
  onPaymentChange,
  onProviderChange,
  onAdd,
  onRemoveExtra,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <SectionCard
      title={t("tourDetail.title")}
      subtitle={
        t("tourDetail.completedCount", {
          n: tableTotals.n,
          count: tableTotals.n,
          defaultValue: "{{n}} tours realizados",
        }) +
        (tableTotals.extras > 0
          ? ` · ${t("tourDetail.extrasCount", {
              n: tableTotals.extras,
              defaultValue: "{{n}} extras",
            })}`
          : "")
      }
      action={
        <GuideBillingFilters
          payment={payment}
          provider={provider}
          providers={providers}
          onPaymentChange={onPaymentChange}
          onProviderChange={onProviderChange}
          onAdd={onAdd}
        />
      }
    >
      {extrasFailed && (
        <p className="border-b border-base-content/10 px-4 py-2 text-xs text-warning sm:px-5">
          {t("extra.loadFailed", {
            defaultValue:
              "No se pudieron cargar las radios o los cobros extra. Los tours se muestran con normalidad.",
          })}
        </p>
      )}

      {paymentsFailed && (
        <p className="border-b border-base-content/10 px-4 py-2 text-xs text-warning sm:px-5">
          {t("tourDetail.paymentsLoadFailed", {
            defaultValue:
              "No se pudo cargar el estado de las comisiones: pueden aparecer como pendientes aunque ya estén pagadas.",
          })}
        </p>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 opacity-20">
          <span className="text-3xl">📋</span>
          <span className="text-sm">
            {isEmptyData
              ? t("empty.noTours")
              : t("empty.noResults", {
                  defaultValue: "Ningún tour con estos filtros",
                })}
          </span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={TH_LEFT}>{t("tourDetail.date")}</th>
                <th className={TH_LEFT}>{t("tourDetail.serviceId")}</th>
                <th className={TH_LEFT}>{t("tourDetail.tour")}</th>
                <th className={TH_LEFT}>{t("tourDetail.provider")}</th>
                <th className={TH_LEFT}>{t("tourDetail.operator")}</th>
                <th className={TH_LEFT}>
                  {t("tourDetail.role", { defaultValue: "Rol" })}
                </th>
                <th className={TH_LEFT}>
                  {t("tourDetail.payment", { defaultValue: "Cobro" })}
                </th>
                <th className={TH_RIGHT}>
                  {t("tourDetail.yourShare", { defaultValue: "Tu parte" })}
                </th>
                <th className={TH_RIGHT}>
                  {t("tourDetail.toDeliver", { defaultValue: "A entregar" })}
                </th>
                <th className={TH_LEFT}>
                  {t("tourDetail.commissionStatus", {
                    defaultValue: "Estado comisión",
                  })}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                if (item.type === "extra") {
                  return (
                    <GuideExtraRow
                      key={item.extra.id}
                      extra={item.extra}
                      onRemove={onRemoveExtra}
                    />
                  );
                }

                const row = item.row;
                const key = `${row.tour.id}-${row.line.role}`;
                const kids = row.line.counted
                  ? (childrenBySlot.get(row.line.slot) ?? [])
                  : [];
                const open = expanded.has(key);

                const toggler =
                  kids.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggle(key)}
                        aria-expanded={open}
                        aria-label={t("tourDetail.toggleCounted", {
                          defaultValue: "Ver tours ya contados",
                        })}
                        className="btn btn-ghost btn-xs btn-square"
                      >
                        <ChevronRight
                          size={14}
                          className={`transition-transform ${
                            open ? "rotate-90" : ""
                          }`}
                        />
                      </button>
                      <span className="badge badge-ghost badge-xs font-bold">
                        +{kids.length}
                      </span>
                      {row.line.manual && (
                        <button
                          type="button"
                          onClick={() => onResetSlot(row.line.slot)}
                          title={t("tourDetail.resetManual", {
                            defaultValue:
                              "Elegido a mano. Volver al automático",
                          })}
                          className="btn btn-ghost btn-xs gap-1 rounded-lg text-primary"
                        >
                          <RotateCcw size={12} />
                          {t("tourDetail.manual", { defaultValue: "Manual" })}
                        </button>
                      )}
                    </>
                  ) : null;

                return (
                  <Fragment key={key}>
                    <GuideTourRow row={row} paid={paid} toggler={toggler} />
                    {open &&
                      kids.map((kid) => (
                        <GuideTourRow
                          key={`${kid.tour.id}-${kid.line.role}`}
                          row={kid}
                          paid={paid}
                          child
                          onPick={() => onPickTour(kid.line.slot, kid.tour.id)}
                        />
                      ))}
                  </Fragment>
                );
              })}

              <tr className={TR_TOTAL}>
                <td colSpan={7} className={TD}>
                  {filtersActive
                    ? t("tourDetail.filteredTotal", {
                        defaultValue: "Total filtrado",
                      })
                    : t("tourDetail.monthlyTotal")}
                </td>
                <td className={`${TD_NUM} text-base font-black`}>
                  {formatEuro(tableTotals.share)}
                </td>
                <td className={TD_NUM}>{formatEuro(tableTotals.deliver)}</td>
                <td className={TD} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
