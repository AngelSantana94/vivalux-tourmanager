import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Info } from "lucide-react";
import {
  getRateEntries,
  type RateEntry,
  type RateProduct,
} from "../../../shared/domain/billing";
import {
  SectionCard,
  TD,
  TD_NUM,
  TH_LEFT,
  TH_RIGHT,
  THEAD_ROW,
  TR_BODY,
} from "./BillingBlocks";
import { formatEuro } from "../../../shared/utils/format";

const PRODUCT_LABEL: Record<RateProduct, string> = {
  brujas: "Brujas",
  gante: "Gante",
  two_cities: "2 ciudades",
  night: "Nocturna Brujas",
  city: "Ciudad + tipo",
  any: "Cualquiera",
  radio: "Alquiler de radio (por radio)",
};

const PRODUCT_ORDER: RateProduct[] = [
  "brujas",
  "gante",
  "two_cities",
  "night",
  "city",
  "any",
  "radio",
];

// Tarifas de cada operador, de SOLO LECTURA (se editan en el Directorio).
// Los importes son POR GUÍA: cada back-up asignado cobra lo mismo y suma su
// propia comisión.
export default function OperatorRatesTable() {
  const { t } = useTranslation("billing");
  const [open, setOpen] = useState(false);

  const rows = useMemo<RateEntry[]>(
    () =>
      [...getRateEntries()].sort(
        (a, b) =>
          (a.operatorName ?? "").localeCompare(b.operatorName ?? "", "es") ||
          PRODUCT_ORDER.indexOf(a.product) - PRODUCT_ORDER.indexOf(b.product) ||
          (a.city ?? "").localeCompare(b.city ?? "", "es") ||
          (a.tourType ?? "").localeCompare(b.tourType ?? "", "es") ||
          Number(a.invoiced) - Number(b.invoiced),
      ),
    [],
  );

  return (
    <SectionCard
      title={t("rates.title", { defaultValue: "Tarifas por operador" })}
      subtitle={t("rates.subtitle", {
        n: rows.length,
        defaultValue: "{{n}} tarifas, por guía",
      })}
      action={
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="btn btn-sm btn-ghost gap-1.5 rounded-xl"
        >
          {open
            ? t("rates.hide", { defaultValue: "Ocultar" })
            : t("rates.show", { defaultValue: "Ver tarifas" })}
          <ChevronDown
            size={14}
            className={`transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      }
    >
      {open && (
        <>
          <div className="flex items-start gap-2 border-b border-base-content/10 bg-sky-50 px-4 py-3 text-xs text-sky-800 sm:px-5">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              {t("rates.readOnlyNote", {
                defaultValue:
                  "Solo lectura. Para editar los precios ve a Directorio → proveedor → Operadores → Tarifas.",
              })}
            </p>
          </div>

          {rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-base-content/40">
              {t("rates.empty", { defaultValue: "Todavía no hay tarifas." })}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className={TH_LEFT}>
                      {t("rates.operator", { defaultValue: "Operador" })}
                    </th>
                    <th className={TH_LEFT}>
                      {t("rates.product", { defaultValue: "Producto" })}
                    </th>
                    <th className={TH_LEFT}>
                      {t("rates.payment", { defaultValue: "Cobro" })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("rates.price", { defaultValue: "Cobrar" })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("rates.guidePay", { defaultValue: "Pago guía" })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("rates.commission", { defaultValue: "Comisión" })}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {rows.map((row, i) => {
                    const first =
                      i === 0 || rows[i - 1].operatorId !== row.operatorId;

                    return (
                      <tr
                        key={`${row.operatorId}-${row.product}-${row.city ?? ""}-${row.tourType ?? ""}-${row.invoiced}`}
                        className={TR_BODY}
                      >
                        <td className={`${TD} font-semibold`}>
                          {first ? (row.operatorName ?? "—") : ""}
                        </td>
                        <td className={`${TD} text-base-content/70`}>
                          {row.product === "city"
                            ? [row.city, row.tourType]
                                .filter(Boolean)
                                .join(" · ")
                            : PRODUCT_LABEL[row.product]}
                        </td>
                        <td className={TD}>
                          {row.invoiced ? (
                            <span className="badge badge-warning badge-sm font-semibold">
                              {t("rates.invoice", { defaultValue: "Factura" })}
                            </span>
                          ) : (
                            <span className="badge badge-success badge-sm font-semibold">
                              {t("rates.cash", { defaultValue: "Efectivo" })}
                            </span>
                          )}
                        </td>
                        <td className={`${TD_NUM} font-bold`}>
                          {formatEuro(row.price)}
                        </td>
                        <td className={`${TD_NUM} text-base-content/70`}>
                          {formatEuro(row.guide)}
                        </td>
                        <td
                          className={`${TD_NUM} text-base-content/70`}
                          title={
                            row.invoiced
                              ? t("rates.internalCommission", {
                                  defaultValue:
                                    "Se gestiona internamente por facturación",
                                })
                              : undefined
                          }
                        >
                          {row.commission === null
                            ? "—"
                            : formatEuro(row.commission)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="border-t border-base-content/10 px-4 py-3 text-xs leading-relaxed text-base-content/45 sm:px-5">
            {t("rates.legend", {
              defaultValue:
                "Efectivo: el guía cobra el precio en efectivo, se queda su parte y entrega la comisión a la coordinación. Factura: se factura al operador y la comisión se gestiona internamente. Cada back-up asignado cobra lo mismo y suma su propia comisión.",
            })}
          </p>
        </>
      )}
    </SectionCard>
  );
}
