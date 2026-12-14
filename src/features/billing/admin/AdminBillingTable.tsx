import { Check, Plus, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { payKey } from "../services/commissionPayments.adapter";
import {
  SectionCard,
  TD,
  TD_NUM,
  TH_LEFT,
  TH_RIGHT,
  THEAD_ROW,
  TR_TOTAL,
} from "../components/BillingBlocks";
import {
  formatEntryDate,
  formatEuro,
  formatEuroOrDash,
} from "../../../shared/utils/format";
import { isCollectable } from "../utils";
import { guideNameOf } from "./helpers";
import type { DetailRow, RadioLine } from "./types";

interface Props {
  detailRows: DetailRow[];
  radioLines: RadioLine[];
  totals: { total: number; guide: number; commission: number };
  paid: Set<string>;
  saving: Set<string>;
  onSetCollected: (tourId: string, guideId: string, collected: boolean) => void;
}

// Detalle por tour: una fila por guía y, debajo, las radios del tour.
export default function AdminBillingTable({
  detailRows,
  radioLines,
  totals,
  paid,
  saving,
  onSetCollected,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <SectionCard
      title={t("tourDetail.title")}
      subtitle={
        radioLines.length > 0
          ? t("tourDetail.radiosIncluded", {
              n: radioLines.length,
              defaultValue: "Incluye {{n}} alquileres de radios",
            })
          : undefined
      }
      action={
        <button
          type="button"
          disabled
          title={t("tourDetail.manualTourDisabled")}
          className="btn btn-sm gap-2 border-none bg-base-content font-semibold text-base-100 disabled:opacity-30"
        >
          <Plus size={14} />
          {t("tourDetail.addTourManually")}
        </button>
      }
    >
      {detailRows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 opacity-20">
          <span className="text-3xl">📋</span>
          <span className="text-sm">{t("empty.noTours")}</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1280px] text-sm">
            <thead>
              <tr className={THEAD_ROW}>
                <th className={TH_LEFT}>{t("tourDetail.date")}</th>
                <th className={TH_LEFT}>{t("tourDetail.serviceId")}</th>
                <th className={TH_LEFT}>{t("tourDetail.tour")}</th>
                <th className={TH_LEFT}>{t("tourDetail.provider")}</th>
                <th className={TH_LEFT}>{t("tourDetail.operator")}</th>
                <th className={TH_LEFT}>
                  {t("tourDetail.guide", { defaultValue: "Guía" })}
                </th>
                <th className={TH_RIGHT}>{t("tourDetail.totalTour")}</th>
                <th className={TH_RIGHT}>
                  {t("tourDetail.guideShare", {
                    defaultValue: "Parte guías",
                  })}
                </th>
                <th className={TH_RIGHT}>
                  {t("tourDetail.commission", { defaultValue: "Comisión" })}
                </th>
                <th className={TH_LEFT}>
                  {t("tourDetail.commissionStatus", {
                    defaultValue: "Estado comisión",
                  })}
                </th>
                <th className={TH_LEFT}>
                  {t("tourDetail.action", { defaultValue: "Acción" })}
                </th>
              </tr>
            </thead>
            <tbody>
              {detailRows.map(({ key, tour, bill, line, radio, first }) => {
                // ── Fila de alquiler de radios ──
                // Sin acción ni estado de comisión: todavía no hay regla de
                // cobro de comisión para las radios.
                if (radio) {
                  return (
                    <tr
                      key={key}
                      className="border-t border-base-content/5 bg-base-200/40 hover:bg-base-content/[0.02]"
                    >
                      <td
                        className={`${TD} whitespace-nowrap pl-6 text-base-content/60`}
                      >
                        <span className="capitalize">
                          {formatEntryDate(tour.date)}
                        </span>
                        <span className="ml-1.5 text-[10px] font-bold text-base-content/35">
                          {tour.period}
                        </span>
                      </td>
                      <td
                        className={`${TD} font-mono text-xs text-base-content/60`}
                      >
                        {tour.serviceId ?? "—"}
                      </td>
                      <td className={`${TD} text-base-content/70`}>
                        <div>
                          {t("tourDetail.radioRental", {
                            defaultValue: "Alquiler de radios",
                          })}
                          {` ×${radio.quantity}`}
                        </div>
                      </td>
                      <td className={`${TD} text-base-content/70`}>
                        {tour.providerName ?? "—"}
                      </td>
                      <td className={`${TD} text-base-content/70`}>
                        {tour.operatorName ?? "—"}
                      </td>
                      <td className={`${TD} text-base-content/70`}>
                        <div>{radio.guideName ?? "—"}</div>
                        <div className="text-[11px] text-base-content/40">
                          {t("tourDetail.radios", { defaultValue: "Radios" })}
                        </div>
                      </td>
                      <td className={`${TD_NUM} font-bold`}>
                        <div className="flex flex-col items-end gap-0.5">
                          {formatEuro(radio.total)}
                          <span className="badge badge-ghost badge-xs">
                            {radio.invoiced
                              ? t("rates.invoice", {
                                  defaultValue: "Factura",
                                })
                              : t("rates.cash", { defaultValue: "Efectivo" })}
                          </span>
                        </div>
                      </td>
                      <td className={`${TD_NUM} text-base-content/70`}>
                        {formatEuro(radio.guide)}
                      </td>
                      <td className={`${TD_NUM} text-base-content/70`}>
                        {formatEuroOrDash(radio.commission)}
                      </td>
                      <td className={TD}>
                        <span className="text-base-content/40">—</span>
                      </td>
                      <td className={TD}>
                        <span className="text-base-content/40">—</span>
                      </td>
                    </tr>
                  );
                }

                // Sin guía asignado el tour se cuenta una vez (como antes).
                const shown = line ? line.counted : true;
                const rated = line ? line.fin.rated : bill.rated;
                const invoiced = line ? line.fin.invoiced : bill.invoiced;
                const total = line ? line.fin.total : bill.total;
                const guideShare = line ? line.fin.guide : bill.guide;
                const commission = line ? line.fin.commission : bill.commission;

                const collectable = line !== null && isCollectable(line);
                const payment = line ? payKey(line.tourId, line.guideId) : "";
                const isPaid = collectable && paid.has(payment);
                const isSaving = collectable && saving.has(payment);

                const name = line
                  ? (guideNameOf(tour, line.guideId) ??
                    t("tourDetail.backup", { defaultValue: "Back-up" }))
                  : t("tourDetail.noGuide");

                return (
                  <tr
                    key={key}
                    className={`hover:bg-base-content/[0.02] ${
                      first
                        ? "border-t-2 border-base-content/15"
                        : "border-t border-base-content/5"
                    }`}
                  >
                    <td className={`${TD} whitespace-nowrap font-semibold`}>
                      <span className="capitalize">
                        {formatEntryDate(tour.date)}
                      </span>
                      <span className="ml-1.5 text-[10px] font-bold text-base-content/35">
                        {tour.period}
                      </span>
                    </td>
                    <td
                      className={`${TD} font-mono text-xs text-base-content/60`}
                    >
                      {tour.serviceId ?? "—"}
                    </td>
                    <td className={`${TD} text-base-content/70`}>
                      <div>{tour.tourType ?? "—"}</div>
                      {tour.city && (
                        <div className="text-[11px] text-base-content/40">
                          {tour.city}
                        </div>
                      )}
                    </td>
                    <td className={`${TD} text-base-content/70`}>
                      {tour.providerName ?? "—"}
                    </td>
                    <td className={`${TD} text-base-content/70`}>
                      {tour.operatorName ?? "—"}
                    </td>

                    {/* Guía de esta fila (lead o back-up) */}
                    <td className={`${TD} text-base-content/70`}>
                      <div>{name}</div>
                      {line && (
                        <div className="text-[11px] text-base-content/40">
                          {line.role === "lead"
                            ? t("tourDetail.lead", { defaultValue: "Lead" })
                            : t("tourDetail.backupN", {
                                n: line.roleRank,
                                defaultValue: "Back-up {{n}}",
                              })}
                        </div>
                      )}
                      {line && !line.counted && (
                        <div className="mt-0.5 text-[11px] font-medium text-amber-600">
                          {t("tourDetail.countedIn", {
                            id: line.countedIn ?? "—",
                            defaultValue: "Ya contado en {{id}}",
                          })}
                        </div>
                      )}
                    </td>

                    {/* Importe */}
                    <td className={`${TD_NUM} font-bold`}>
                      {!shown ? (
                        <span className="font-normal text-base-content/40">
                          —
                        </span>
                      ) : rated ? (
                        <div className="flex flex-col items-end gap-0.5">
                          {formatEuro(total)}
                          <span className="badge badge-ghost badge-xs">
                            {invoiced
                              ? t("rates.invoice", {
                                  defaultValue: "Factura",
                                })
                              : t("rates.cash", { defaultValue: "Efectivo" })}
                          </span>
                        </div>
                      ) : (
                        <span className="badge badge-warning badge-sm">
                          {t("tourDetail.noRate", {
                            defaultValue: "Sin tarifa",
                          })}
                        </span>
                      )}
                    </td>
                    <td className={`${TD_NUM} text-base-content/70`}>
                      {shown && rated ? formatEuro(guideShare) : "—"}
                    </td>
                    <td className={`${TD_NUM} text-base-content/70`}>
                      {shown && rated ? formatEuroOrDash(commission) : "—"}
                    </td>

                    {/* Estado de la comisión */}
                    <td className={TD}>
                      {!collectable ? (
                        <span className="text-base-content/40">—</span>
                      ) : isPaid ? (
                        <span className="text-xs font-semibold text-green-700">
                          {t("tourDetail.statusPaid", {
                            defaultValue: "Pagada",
                          })}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-amber-700">
                          {t("tourDetail.statusPending", {
                            defaultValue: "Pendiente",
                          })}
                        </span>
                      )}
                    </td>

                    {/* Acción: Cobrar ⇄ Cobrado (con deshacer) */}
                    <td className={TD}>
                      {!collectable || !line ? (
                        <span className="text-base-content/40">—</span>
                      ) : isPaid ? (
                        <div className="flex items-center gap-1.5">
                          <span className="badge badge-success gap-1 whitespace-nowrap font-semibold">
                            <Check size={12} strokeWidth={3} />
                            {t("tourDetail.collected", {
                              defaultValue: "Cobrado",
                            })}
                          </span>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => {
                              if (
                                window.confirm(
                                  t("tourDetail.undoConfirm", {
                                    defaultValue:
                                      "¿Volver esta comisión a pendiente?",
                                  }),
                                )
                              ) {
                                onSetCollected(
                                  line.tourId,
                                  line.guideId,
                                  false,
                                );
                              }
                            }}
                            title={t("tourDetail.undo", {
                              defaultValue: "Deshacer cobro",
                            })}
                            aria-label={t("tourDetail.undo", {
                              defaultValue: "Deshacer cobro",
                            })}
                            className="btn btn-ghost btn-xs btn-square"
                          >
                            {isSaving ? (
                              <span className="loading loading-spinner loading-xs" />
                            ) : (
                              <Undo2 size={14} />
                            )}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            onSetCollected(line.tourId, line.guideId, true)
                          }
                          className="btn btn-warning btn-xs whitespace-nowrap font-semibold"
                        >
                          {isSaving && (
                            <span className="loading loading-spinner loading-xs" />
                          )}
                          {t("tourDetail.collect", {
                            defaultValue: "Cobrar",
                          })}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}

              <tr className={TR_TOTAL}>
                <td colSpan={6} className={TD}>
                  {t("tourDetail.monthlyTotal")}
                </td>
                <td className={TD_NUM}>{formatEuro(totals.total)}</td>
                <td className={TD_NUM}>{formatEuro(totals.guide)}</td>
                <td className={TD_NUM}>{formatEuro(totals.commission)}</td>
                <td colSpan={2} className={TD} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
