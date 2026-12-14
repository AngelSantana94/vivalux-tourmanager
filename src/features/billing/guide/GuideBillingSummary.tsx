import { Banknote, Euro, FileText, HandCoins } from "lucide-react";
import { useTranslation } from "react-i18next";
import { KPICard } from "../components/BillingBlocks";
import { formatEuro } from "../../../shared/utils/format";

interface Props {
  kpis: {
    share: number;
    deliver: number;
    pending: number;
    invoiceSum: number;
    invoiceN: number;
    cashSum: number;
    cashN: number;
  };
}

export default function GuideBillingSummary({ kpis }: Props) {
  const { t } = useTranslation("billing");

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 sm:gap-4">
      <KPICard
        label={t("kpis.yourShare", { defaultValue: "Tu parte" })}
        value={formatEuro(kpis.share)}
        sub={
          kpis.pending > 0
            ? t("kpis.pendingRate", {
                n: kpis.pending,
                defaultValue: "{{n}} tours pendientes de tarifa",
              })
            : undefined
        }
        icon={Euro}
      />
      <KPICard
        label={t("kpis.toDeliver", { defaultValue: "A entregar" })}
        value={formatEuro(kpis.deliver)}
        sub={t("kpis.toDeliverHint", {
          defaultValue: "Comisión en efectivo para la coordinación",
        })}
        icon={HandCoins}
      />
      <KPICard
        label={t("kpis.invoiced", { defaultValue: "Facturación" })}
        value={formatEuro(kpis.invoiceSum)}
        sub={t("kpis.invoicedHint", {
          n: kpis.invoiceN,
          defaultValue: "{{n}} cobros facturados",
        })}
        icon={FileText}
      />
      <KPICard
        label={t("kpis.cash", { defaultValue: "Efectivo" })}
        value={formatEuro(kpis.cashSum)}
        sub={t("kpis.cashHint", {
          n: kpis.cashN,
          defaultValue: "{{n}} cobros en efectivo",
        })}
        icon={Banknote}
      />
    </div>
  );
}
