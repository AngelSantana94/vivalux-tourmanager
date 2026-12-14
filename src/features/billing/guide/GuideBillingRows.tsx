import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { payKey } from "../services/commissionPayments.adapter";
import type { BillingExtra } from "../services/billingExtra.adapter";
import { TD, TD_NUM, TR_BODY } from "../components/BillingBlocks";
import {
  formatEntryDate,
  formatEuro,
  formatEuroOrDash,
} from "../../../shared/utils/format";
import { isCollectable } from "../utils";
import type { Row } from "./types";

interface TourRowProps {
  row: Row;
  paid: Set<string>;
  child?: boolean;
  toggler?: ReactNode;
  onPick?: () => void;
}

// Fila de un tour (padre o hija). Las hijas van atenuadas y sin importes.
export function GuideTourRow({
  row,
  paid,
  child,
  toggler,
  onPick,
}: TourRowProps) {
  const { t } = useTranslation("billing");
  const { line, tour } = row;
  const { fin } = line;
  const muted = line.counted && !child ? "" : "opacity-60";

  // Estado de la comisión que el guía debe entregar (mismos textos y
  // colores que la vista de la administración).
  const collectable = isCollectable(line);
  const isPaid = collectable && paid.has(payKey(line.tourId, line.guideId));

  return (
    <tr className={`${TR_BODY} ${child ? "bg-base-200/40" : ""}`}>
      <td
        className={`${TD} whitespace-nowrap font-semibold ${muted} ${
          child ? "pl-9" : ""
        }`}
      >
        <span className="inline-flex items-center gap-1">
          {toggler}
          <span className="capitalize">{formatEntryDate(tour.date)}</span>
          <span className="ml-0.5 text-[10px] font-bold text-base-content/35">
            {tour.period}
          </span>
        </span>
      </td>
      <td className={`${TD} font-mono text-xs text-base-content/60 ${muted}`}>
        {tour.serviceId ?? "—"}
      </td>
      <td className={`${TD} text-base-content/70 ${muted}`}>
        <div>{tour.tourType ?? "—"}</div>
        {tour.city && (
          <div className="text-[11px] text-base-content/40">{tour.city}</div>
        )}
      </td>
      <td className={`${TD} text-base-content/70 ${muted}`}>
        {tour.providerName ?? "—"}
      </td>
      <td className={`${TD} text-base-content/70 ${muted}`}>
        {tour.operatorName ?? "—"}
      </td>

      <td className={`${TD} ${muted}`}>
        <span
          className={`badge badge-sm ${
            line.role === "lead" ? "badge-primary badge-outline" : "badge-ghost"
          }`}
        >
          {line.role === "lead"
            ? t("tourDetail.roleLead", { defaultValue: "Lead" })
            : t("tourDetail.roleBackup", { defaultValue: "Back-up" })}
        </span>
      </td>

      <td className={`${TD} ${muted}`}>
        {fin.rated ? (
          fin.invoiced ? (
            <span className="badge badge-warning badge-sm font-semibold">
              {t("rates.invoice", { defaultValue: "Factura" })}
            </span>
          ) : (
            <span className="badge badge-success badge-sm font-semibold">
              {t("rates.cash", { defaultValue: "Efectivo" })}
            </span>
          )
        ) : (
          "—"
        )}
      </td>

      {line.counted ? (
        <>
          <td className={`${TD_NUM} font-bold`}>
            {fin.rated ? (
              formatEuro(fin.guide)
            ) : (
              <span className="badge badge-ghost badge-sm">
                {t("tourDetail.pending", { defaultValue: "Pendiente" })}
              </span>
            )}
          </td>
          <td className={`${TD_NUM} text-base-content/70`}>
            {formatEuroOrDash(fin.commission)}
          </td>
        </>
      ) : (
        <td colSpan={2} className={`${TD} text-right`}>
          <div className="flex flex-col items-end gap-1">
            <span className="text-[11px] font-medium text-amber-600">
              {t("tourDetail.alreadyCounted", {
                id: line.countedIn ?? "",
                defaultValue: "Ya contado en {{id}}",
              })}
            </span>
            {onPick && (
              <button
                type="button"
                onClick={onPick}
                className="btn btn-ghost btn-xs rounded-lg"
              >
                {t("tourDetail.chargeHere", {
                  defaultValue: "Cobrar en este tour",
                })}
              </button>
            )}
          </div>
        </td>
      )}

      {/* Estado de la comisión a entregar */}
      <td className={TD}>
        {!collectable ? (
          <span className="text-base-content/40">—</span>
        ) : isPaid ? (
          <span className="text-xs font-semibold text-green-700">
            {t("tourDetail.statusPaid", { defaultValue: "Pagada" })}
          </span>
        ) : (
          <span className="text-xs font-semibold text-amber-700">
            {t("tourDetail.statusPending", { defaultValue: "Pendiente" })}
          </span>
        )}
      </td>
    </tr>
  );
}

interface ExtraRowProps {
  extra: BillingExtra;
  onRemove: (extra: BillingExtra) => void;
}

// Fila de un cobro extra (radios o añadido a mano). Siempre suma.
// Las radios automáticas (tour_radios) con comisión tienen su propio estado
// de cobro; los extras a mano no tienen seguimiento y muestran "—".
export function GuideExtraRow({ extra, onRemove }: ExtraRowProps) {
  const { t } = useTranslation("billing");

  return (
    <tr className={TR_BODY}>
      <td className={`${TD} whitespace-nowrap font-semibold`}>
        <span className="capitalize">{formatEntryDate(extra.date)}</span>
      </td>
      <td className={`${TD} font-mono text-xs text-base-content/60`}>
        {extra.serviceId ?? "—"}
      </td>
      <td className={`${TD} text-base-content/70`}>
        <div>
          {extra.concept}
          {extra.quantity ? ` ×${extra.quantity}` : ""}
        </div>
        {extra.detail && (
          <div className="text-[11px] text-base-content/40">{extra.detail}</div>
        )}
      </td>
      <td className={`${TD} text-base-content/70`}>
        {extra.providerName ?? "—"}
      </td>
      <td className={`${TD} text-base-content/70`}>
        {extra.operatorName ?? "—"}
      </td>
      <td className={TD}>
        <div className="flex items-center gap-1">
          <span className="badge badge-ghost badge-sm">
            {extra.kind === "radio"
              ? t("extra.badgeRadio", { defaultValue: "Radios" })
              : t("extra.badgeExtra", { defaultValue: "Extra" })}
          </span>
          {extra.deletable && (
            <button
              type="button"
              onClick={() => onRemove(extra)}
              aria-label={t("extra.delete", { defaultValue: "Eliminar cobro" })}
              className="btn btn-ghost btn-xs btn-square text-base-content/40 hover:text-error"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </td>
      <td className={TD}>
        {extra.payment === "invoice" ? (
          <span className="badge badge-warning badge-sm font-semibold">
            {t("rates.invoice", { defaultValue: "Factura" })}
          </span>
        ) : (
          <span className="badge badge-success badge-sm font-semibold">
            {t("rates.cash", { defaultValue: "Efectivo" })}
          </span>
        )}
      </td>
      <td className={`${TD_NUM} font-bold`}>{formatEuro(extra.guide)}</td>
      <td className={`${TD_NUM} text-base-content/70`}>
        {formatEuroOrDash(extra.commission)}
      </td>
      <td className={TD}>
        {extra.radioId && extra.commission ? (
          extra.commissionPaid ? (
            <span className="text-xs font-semibold text-green-700">
              {t("tourDetail.statusPaid", { defaultValue: "Pagada" })}
            </span>
          ) : (
            <span className="text-xs font-semibold text-amber-700">
              {t("tourDetail.statusPending", { defaultValue: "Pendiente" })}
            </span>
          )
        ) : (
          <span className="text-base-content/40">—</span>
        )}
      </td>
    </tr>
  );
}
