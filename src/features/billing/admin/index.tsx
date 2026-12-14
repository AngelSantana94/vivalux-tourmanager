import { useTranslation } from "react-i18next";
import OperatorRatesTable from "../components/OperatorRateTable";
import AdminBillingSummary from "./AdminBillingSummary";
import AdminProviderSection from "./AdminProviderSection";
import AdminBillingTable from "./AdminBillingTable";
import { useAdminBilling } from "./useAdminBilling";

// Facturación general (vista de la administración) de un mes.
export default function AdminBilling({ month }: { month: string }) {
  const { t } = useTranslation("billing");
  const b = useAdminBilling(month);

  if (b.error) {
    return (
      <div className="flex h-40 items-center justify-center px-4">
        <span className="text-center text-sm text-error">{b.error}</span>
      </div>
    );
  }

  if (!b.tours) {
    return (
      <div className="flex h-40 items-center justify-center gap-3 opacity-30">
        <span className="loading loading-spinner loading-sm" />
        <span className="text-sm">{t("loading.loadingData")}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <AdminBillingSummary
        actionError={b.actionError}
        radiosFailed={b.radiosFailed}
        totals={b.totals}
        unrated={b.unrated}
      />

      {/* Por proveedor y operador */}
      {b.groups.length > 0 && (
        <AdminProviderSection
          groups={b.groups}
          view={b.providerView}
          onChangeView={b.setProviderView}
        />
      )}

      <AdminBillingTable
        detailRows={b.detailRows}
        radioLines={b.radioLines}
        totals={b.totals}
        paid={b.paid}
        saving={b.saving}
        onSetCollected={b.setCollected}
      />

      {/* Tarifas por operador (solo lectura) */}
      <OperatorRatesTable />
    </div>
  );
}
