import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { getRadioRate, normalize } from "./BillingRules";
import {
  addBillingExtra,
  fetchBillingDirectory,
  type BillingDirectory,
  type ExtraKind,
  type ExtraPayment,
} from "./Services/BillingExtra.adapter";
import { formatEuro } from "./BillingBlocks";

const EMPTY_DIRECTORY: BillingDirectory = { providers: [], operators: [] };

const round2 = (n: number) => Math.round(n * 100) / 100;

// Admite coma o punto decimal.
function toNumber(raw: string): number {
  const n = parseFloat(raw.replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

function monthBounds(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const lastDay = new Date(year, mon, 0).getDate();
  return {
    min: `${month}-01`,
    max: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

function defaultDate(month: string) {
  const today = new Date().toLocaleDateString("sv-SE");
  return today.startsWith(month) ? today : `${month}-01`;
}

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
  const { min, max } = useMemo(() => monthBounds(month), [month]);

  const [directory, setDirectory] = useState<BillingDirectory>(EMPTY_DIRECTORY);
  const [kind, setKind] = useState<ExtraKind>("radio");
  const [date, setDate] = useState(() => defaultDate(month));
  const [quantity, setQuantity] = useState("1");
  const [concept, setConcept] = useState("");
  const [providerName, setProviderName] = useState("");
  const [operatorName, setOperatorName] = useState("");
  const [payment, setPayment] = useState<ExtraPayment>("cash");
  const [amount, setAmount] = useState("");
  const [commission, setCommission] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cada vez que se abre: formulario limpio y sugerencias frescas.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    setKind("radio");
    setDate(defaultDate(month));
    setQuantity("1");
    setConcept("");
    setProviderName("");
    setOperatorName("");
    setPayment("cash");
    setAmount("");
    setCommission("");
    setNotes("");
    setError(null);

    fetchBillingDirectory()
      .then((d) => {
        if (!cancelled) setDirectory(d);
      })
      .catch(() => {
        // Sin sugerencias: se escribe el nombre a mano.
      });

    return () => {
      cancelled = true;
    };
  }, [open, month]);

  const matchedProvider = useMemo(
    () =>
      directory.providers.find(
        (p) => normalize(p.name) === normalize(providerName),
      ) ?? null,
    [directory, providerName],
  );

  // Con un proveedor de la app elegido, sugiere solo sus operadores.
  const operatorOptions = useMemo(
    () =>
      matchedProvider
        ? directory.operators.filter(
            (o) => !o.providerId || o.providerId === matchedProvider.id,
          )
        : directory.operators,
    [directory, matchedProvider],
  );

  const matchedOperator = useMemo(
    () =>
      directory.operators.find(
        (o) => normalize(o.name) === normalize(operatorName),
      ) ?? null,
    [directory, operatorName],
  );

  const isRadio = kind === "radio";

  // Tarifa de radio del operador elegido (o la de por defecto). El guía se
  // queda con `guide` por radio y entrega `commission` a la coordinación.
  const radioRate = getRadioRate(matchedOperator?.id ?? null);
  const radioQty = Math.trunc(toNumber(quantity));
  const radioOk = Number.isFinite(radioQty) && radioQty > 0;
  const radioTotal = radioOk ? radioQty * radioRate.guide : 0;
  const radioDeliver = radioOk ? radioQty * radioRate.commission : 0;

  const submit = async () => {
    setError(null);

    if (!date || date < min || date > max) {
      setError(
        t("extra.errors.date", {
          defaultValue: "La fecha debe estar dentro del mes que estás viendo.",
        }),
      );
      return;
    }

    let finalConcept: string;
    let finalAmount: number;
    let finalCommission: number | null = null;
    let finalQuantity: number | null = null;

    if (isRadio) {
      if (!radioOk) {
        setError(
          t("extra.errors.quantity", {
            defaultValue: "Indica cuántas radios (mínimo 1).",
          }),
        );
        return;
      }
      finalConcept = t("extra.radioConcept", {
        defaultValue: "Alquiler de radios",
      });
      finalAmount = round2(radioQty * radioRate.guide);
      finalCommission =
        radioRate.commission > 0
          ? round2(radioQty * radioRate.commission)
          : null;
      finalQuantity = radioQty;
    } else {
      if (!concept.trim()) {
        setError(
          t("extra.errors.concept", {
            defaultValue: "Escribe un concepto.",
          }),
        );
        return;
      }
      if (!providerName.trim() && !operatorName.trim()) {
        setError(
          t("extra.errors.who", {
            defaultValue: "Indica el proveedor o el operador.",
          }),
        );
        return;
      }
      const parsed = toNumber(amount);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError(
          t("extra.errors.amount", {
            defaultValue: "Indica un importe válido.",
          }),
        );
        return;
      }
      finalConcept = concept.trim();
      finalAmount = parsed;

      if (payment === "cash") {
        const c = commission.trim() === "" ? 0 : toNumber(commission);
        if (!Number.isFinite(c) || c < 0) {
          setError(
            t("extra.errors.commission", {
              defaultValue: "La cantidad a entregar no es válida.",
            }),
          );
          return;
        }
        finalCommission = c;
      }
    }

    setSaving(true);
    try {
      await addBillingExtra({
        guideId,
        kind,
        date,
        concept: finalConcept,
        quantity: finalQuantity,
        providerId: matchedProvider?.id ?? null,
        providerName: providerName.trim() || null,
        operatorId: matchedOperator?.id ?? null,
        operatorName: operatorName.trim() || null,
        payment: isRadio ? "cash" : payment,
        amount: finalAmount,
        commission: finalCommission,
        notes: notes.trim() || null,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("extra.errors.save", { defaultValue: "No se pudo guardar." }),
      );
    } finally {
      setSaving(false);
    }
  };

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
                      payment === "cash" ? "btn-success" : "btn-ghost border-base-300"
                    }`}
                  >
                    {t("rates.cash", { defaultValue: "Efectivo" })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayment("invoice")}
                    className={`btn btn-sm join-item flex-1 ${
                      payment === "invoice" ? "btn-warning" : "btn-ghost border-base-300"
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
                      {t("extra.commission", { defaultValue: "A entregar (€)" })}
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