import { useTranslation } from "react-i18next";
import { formatEuro } from "../../../shared/utils/format";
import type { ExtraKind } from "../services/billingExtra.adapter";
import { useBillingExtraForm } from "../hooks/useBillingExtraForm";

export default function AddBillingExtraModal({
  open,
  onClose,
  onSaved,
  guideId,
  month,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  guideId: string;
  month: string;
}) {
  const { t } = useTranslation("billing");
  const {
    min,
    max,
    directory,
    operatorOptions,
    kind,
    setKind,
    date,
    setDate,
    quantity,
    setQuantity,
    concept,
    setConcept,
    providerName,
    setProviderName,
    operatorName,
    setOperatorName,
    payment,
    setPayment,
    amount,
    setAmount,
    commission,
    setCommission,
    notes,
    setNotes,
    saving,
    error,
    isRadio,
    radioRate,
    radioTotal,
    radioDeliver,
    submit,
  } = useBillingExtraForm({ open, onClose, onSaved, guideId, month });

  if (!open) return null;

  const labelCls = "mb-1 block text-xs font-semibold text-base-content/60";
  const inputCls = "input input-bordered input-sm w-full rounded-xl";

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true">
      <div className="modal-box max-w-lg rounded-2xl">
        <h3 className="text-lg font-bold">
          {t("extra.title", { defaultValue: "Añadir cobro" })}
        </h3>
        <p className="mt-1 text-xs text-base-content/50">
          {t("extra.subtitle", {
            defaultValue:
              "Se guarda aparte y se suma a tu facturación de este mes.",
          })}
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <div>
            <label className={labelCls}>
              {t("extra.kind", { defaultValue: "Tipo de cobro" })}
            </label>
            <select
              className="select select-bordered select-sm w-full rounded-xl"
              value={kind}
              onChange={(e) => {
                const next = e.target.value as ExtraKind;
                setKind(next);
                if (next === "radio") setPayment("cash");
              }}
            >
              <option value="radio">
                {t("extra.kindRadio", { defaultValue: "Alquiler de radios" })}
              </option>
              <option value="tour">
                {t("extra.kindTour", {
                  defaultValue: "Tour de un proveedor de la app",
                })}
              </option>
              <option value="external">
                {t("extra.kindExternal", {
                  defaultValue: "Proveedor u operador externo",
                })}
              </option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>
                {t("extra.date", { defaultValue: "Fecha" })}
              </label>
              <input
                type="date"
                className={inputCls}
                value={date}
                min={min}
                max={max}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            {isRadio && (
              <div>
                <label className={labelCls}>
                  {t("extra.quantity", { defaultValue: "Nº de radios" })}
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  className={inputCls}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
            )}
          </div>

          {isRadio ? (
            <p className="rounded-xl bg-base-200/60 px-3 py-2 text-sm">
              {t("extra.radioSummaryCommission", {
                price: formatEuro(radioRate.price),
                total: formatEuro(radioTotal),
                deliver: formatEuro(radioDeliver),
                defaultValue:
                  "{{price}} por radio · Tu parte {{total}} · A entregar {{deliver}}",
              })}
            </p>
          ) : (
            <div>
              <label className={labelCls}>
                {t("extra.concept", { defaultValue: "Concepto" })}
              </label>
              <input
                type="text"
                className={inputCls}
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                placeholder={t("extra.conceptPlaceholder", {
                  defaultValue: "p. ej. Gante, Club de los 60…",
                })}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>
                {t("tourDetail.provider")}
                {isRadio
                  ? ` (${t("extra.optional", { defaultValue: "opcional" })})`
                  : ""}
              </label>
              <input
                type="text"
                list="billing-extra-providers"
                className={inputCls}
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
              />
              <datalist id="billing-extra-providers">
                {directory.providers.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={labelCls}>
                {t("tourDetail.operator")}
                {isRadio
                  ? ` (${t("extra.optional", { defaultValue: "opcional" })})`
                  : ""}
              </label>
              <input
                type="text"
                list="billing-extra-operators"
                className={inputCls}
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
              />
              <datalist id="billing-extra-operators">
                {operatorOptions.map((o) => (
                  <option key={o.id} value={o.name} />
                ))}
              </datalist>
            </div>
          </div>
          {!isRadio && (
            <p className="-mt-1 text-[11px] text-base-content/45">
              {t("extra.externalHint", {
                defaultValue:
                  "Elige uno de la lista o escribe uno nuevo si es externo.",
              })}
            </p>
          )}

          {!isRadio && (
            <>
              <div>
                <label className={labelCls}>
                  {t("tourDetail.payment", { defaultValue: "Cobro" })}
                </label>
                <div className="join w-full">
                  <button
                    type="button"
                    onClick={() => setPayment("cash")}
                    className={`btn btn-sm join-item flex-1 ${
                      payment === "cash"
                        ? "btn-success"
                        : "btn-ghost border-base-300"
                    }`}
                  >
                    {t("rates.cash", { defaultValue: "Efectivo" })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayment("invoice")}
                    className={`btn btn-sm join-item flex-1 ${
                      payment === "invoice"
                        ? "btn-warning"
                        : "btn-ghost border-base-300"
                    }`}
                  >
                    {t("rates.invoice", { defaultValue: "Factura" })}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>
                    {t("extra.amount", { defaultValue: "Tu parte (€)" })}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    className={inputCls}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
                {payment === "cash" && (
                  <div>
                    <label className={labelCls}>
                      {t("extra.commission", {
                        defaultValue: "A entregar (€)",
                      })}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      className={inputCls}
                      value={commission}
                      onChange={(e) => setCommission(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          <div>
            <label className={labelCls}>
              {t("extra.notes", { defaultValue: "Notas (opcional)" })}
            </label>
            <input
              type="text"
              className={inputCls}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-error">{error}</p>}
        </div>

        <div className="modal-action">
          <button
            type="button"
            className="btn btn-ghost btn-sm rounded-xl"
            onClick={onClose}
            disabled={saving}
          >
            {t("extra.cancel", { defaultValue: "Cancelar" })}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm rounded-xl"
            onClick={submit}
            disabled={saving}
          >
            {saving && <span className="loading loading-spinner loading-xs" />}
            {t("extra.save", { defaultValue: "Guardar" })}
          </button>
        </div>
      </div>
      <div className="modal-backdrop" onClick={saving ? undefined : onClose} />
    </div>
  );
}
