import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { getRadioRate, normalize } from "../../../shared/domain/billing";
import {
  addBillingExtra,
  fetchBillingDirectory,
  type BillingDirectory,
  type ExtraKind,
  type ExtraPayment,
} from "../services/billingExtra.adapter";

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

interface Options {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  guideId: string;
  month: string;
}

// Estado, validación y guardado del formulario "Añadir cobro".
export function useBillingExtraForm({
  open,
  onClose,
  onSaved,
  guideId,
  month,
}: Options) {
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

  return {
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
  };
}
