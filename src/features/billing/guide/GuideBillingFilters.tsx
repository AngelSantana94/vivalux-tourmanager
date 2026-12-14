import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ALL_PROVIDERS, type PaymentFilter } from "./types";

interface Props {
  payment: PaymentFilter;
  provider: string;
  providers: string[];
  onPaymentChange: (value: PaymentFilter) => void;
  onProviderChange: (value: string) => void;
  onAdd: () => void;
}

// Botón "Añadir cobro" y filtros de la tabla (tipo de cobro y proveedor).
export default function GuideBillingFilters({
  payment,
  provider,
  providers,
  onPaymentChange,
  onProviderChange,
  onAdd,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:flex-nowrap sm:justify-end">
      <button
        type="button"
        onClick={onAdd}
        className="btn btn-primary btn-xs h-7 min-h-0 gap-1 rounded-lg"
      >
        <Plus size={12} />
        {t("extra.add", { defaultValue: "Añadir cobro" })}
      </button>

      <select
        className="select select-bordered select-xs h-7 min-h-0 w-auto rounded-lg"
        value={payment}
        onChange={(e) => onPaymentChange(e.target.value as PaymentFilter)}
        aria-label={t("filters.payment", {
          defaultValue: "Tipo de cobro",
        })}
      >
        <option value="all">
          {t("filters.paymentAll", {
            defaultValue: "Factura y Efectivo",
          })}
        </option>
        <option value="invoice">
          {t("rates.invoice", { defaultValue: "Factura" })}
        </option>
        <option value="cash">
          {t("rates.cash", { defaultValue: "Efectivo" })}
        </option>
      </select>

      <select
        className="select select-bordered select-xs h-7 min-h-0 min-w-0 max-w-[9rem] flex-1 rounded-lg sm:max-w-[11rem] sm:flex-none"
        value={provider}
        onChange={(e) => onProviderChange(e.target.value)}
        aria-label={t("filters.provider", { defaultValue: "Proveedor" })}
      >
        <option value={ALL_PROVIDERS}>
          {t("filters.allProviders", {
            defaultValue: "Todos los proveedores",
          })}
        </option>
        {providers.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
