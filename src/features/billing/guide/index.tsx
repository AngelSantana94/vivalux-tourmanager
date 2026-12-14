import { useTranslation } from "react-i18next";
import AddBillingExtraModal from "../components/AddBillingExtraModal";
import GuideBillingSummary from "./GuideBillingSummary";
import GuideBillingTable from "./GuideBillingTable";
import { useGuideBilling } from "./useGuideBilling";

// Facturación de un guía en un mes (la ve el propio guía y la admin al elegirlo).
export default function GuideBilling({
  month,
  guideId,
}: {
  month: string;
  guideId: string;
}) {
  const { t } = useTranslation("billing");
  const b = useGuideBilling(month, guideId);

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
      {/* Bloques: 4 en una fila en escritorio, 2×2 en móvil. No dependen de los filtros. */}
      <GuideBillingSummary kpis={b.kpis} />

      <GuideBillingTable
        items={b.items}
        tableTotals={b.tableTotals}
        childrenBySlot={b.childrenBySlot}
        expanded={b.expanded}
        paid={b.paid}
        paymentsFailed={b.paymentsFailed}
        extrasFailed={b.extrasFailed}
        isEmptyData={b.rowsCount === 0 && b.extrasCount === 0}
        filtersActive={b.filtersActive}
        payment={b.payment}
        provider={b.providerValue}
        providers={b.providers}
        onToggle={b.toggle}
        onPickTour={b.pickTour}
        onResetSlot={b.resetSlot}
        onPaymentChange={b.setPayment}
        onProviderChange={b.setProvider}
        onAdd={() => b.setModalOpen(true)}
        onRemoveExtra={b.removeExtra}
      />

      <AddBillingExtraModal
        open={b.modalOpen}
        onClose={() => b.setModalOpen(false)}
        onSaved={b.reloadExtras}
        guideId={guideId}
        month={month}
      />
    </div>
  );
}
