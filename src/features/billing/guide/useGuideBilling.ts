import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildMonthBilling,
  fetchMonthTours,
  type BillingTour,
  type SlotOverrides,
} from "../../../shared/domain/billing";
import { fetchCommissionPayments } from "../services/commissionPayments.adapter";
import {
  deleteBillingExtra,
  fetchBillingExtras,
  type BillingExtra,
} from "../services/billingExtra.adapter";
import {
  ALL_PROVIDERS,
  type Item,
  type PaymentFilter,
  type Row,
} from "./types";
import { loadOverrides, saveOverrides } from "./overrides";

// Estado y cálculos de la vista de un guía en un mes: tours, comisiones
// cobradas, cobros extra, filtros y totales.
export function useGuideBilling(month: string, guideId: string) {
  const { t } = useTranslation("billing");
  const [tours, setTours] = useState<BillingTour[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Comisiones ya cobradas por la coordinación (clave = payKey(tour, guía)).
  // Se leen aparte: si falla, la vista sigue funcionando y se avisa.
  const [paid, setPaid] = useState<Set<string>>(new Set());
  const [paymentsFailed, setPaymentsFailed] = useState(false);

  // Filtros (solo afectan a la tabla y a su total, no a los bloques de arriba).
  const [payment, setPayment] = useState<PaymentFilter>("all");
  const [provider, setProvider] = useState<string>(ALL_PROVIDERS);
  // Filas padre desplegadas (clave = id del tour + rol).
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // Tour principal elegido a mano por franja (clave "guía|fecha|franja").
  const [overrides, setOverrides] = useState<SlotOverrides>(() =>
    loadOverrides(guideId, month),
  );

  useEffect(() => {
    setOverrides(loadOverrides(guideId, month));
  }, [guideId, month]);

  const pickTour = (slot: string, tourId: string) => {
    const next = { ...overrides, [slot]: tourId };
    setOverrides(next);
    saveOverrides(guideId, month, next);
  };

  const resetSlot = (slot: string) => {
    const next = { ...overrides };
    delete next[slot];
    setOverrides(next);
    saveOverrides(guideId, month, next);
  };

  // Cobros extra (radios + a mano): se leen aparte y nunca bloquean la vista.
  const [extras, setExtras] = useState<BillingExtra[]>([]);
  const [extrasFailed, setExtrasFailed] = useState(false);
  const [extrasReload, setExtrasReload] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setExtras([]);
    setExtrasFailed(false);

    fetchBillingExtras(month, guideId)
      .then((result) => {
        if (cancelled) return;
        setExtras(result.items);
        setExtrasFailed(result.failed);
      })
      .catch((err) => {
        console.warn("Error cargando cobros extra:", err);
        if (!cancelled) setExtrasFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [month, guideId, extrasReload]);

  const removeExtra = async (extra: BillingExtra) => {
    const ok = window.confirm(
      t("extra.confirmDelete", {
        defaultValue: "¿Eliminar este cobro?",
      }),
    );
    if (!ok) return;
    try {
      await deleteBillingExtra(extra.id);
      setExtrasReload((n) => n + 1);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    let cancelled = false;
    setTours(null);
    setPaid(new Set());
    setPaymentsFailed(false);
    setError(null);
    setExpanded(new Set());

    fetchMonthTours(month)
      .then(async (result) => {
        // El estado de las comisiones nunca bloquea la vista: si falla, se
        // muestran los tours igualmente y se avisa.
        let payments = new Set<string>();
        let failed = false;
        try {
          payments = await fetchCommissionPayments(result.map((r) => r.id));
        } catch (err) {
          console.warn("Error cargando estado de las comisiones:", err);
          failed = true;
        }
        if (cancelled) return;
        setPaid(payments);
        setPaymentsFailed(failed);
        setTours(result);
      })
      .catch((err) => {
        console.error("Error cargando tu facturación:", err);
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : t("errors.loadYourBilling"),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [month, t]);

  // Cobras como lead Y como back-up. Si estás en varios tours el mismo día y
  // franja, solo cuenta uno (los demás cuelgan de él en un desplegable).
  const { rows, base } = useMemo(() => {
    const model = buildMonthBilling(tours ?? [], overrides);

    const mine: Row[] = model.lines
      .filter((line) => line.guideId === guideId)
      .map((line) => ({ line, tour: model.tourById.get(line.tourId)! }));

    const acc = {
      share: 0,
      deliver: 0,
      pending: 0,
      invoiceSum: 0,
      invoiceN: 0,
      cashSum: 0,
      cashN: 0,
    };

    for (const { line } of mine) {
      if (!line.counted) continue;
      const { fin } = line;
      acc.share += fin.guide;
      acc.deliver += fin.commission ?? 0;
      if (!fin.rated) {
        acc.pending += 1;
      } else if (fin.invoiced) {
        acc.invoiceSum += fin.guide;
        acc.invoiceN += 1;
      } else {
        acc.cashSum += fin.guide;
        acc.cashN += 1;
      }
    }

    return { rows: mine, base: acc };
  }, [tours, guideId, overrides]);

  // Bloques de arriba = tours + cobros extra (radios y a mano).
  const kpis = useMemo(() => {
    const acc = { ...base };
    for (const e of extras) {
      acc.share += e.guide;
      acc.deliver += e.commission ?? 0;
      if (e.payment === "invoice") {
        acc.invoiceSum += e.guide;
        acc.invoiceN += 1;
      } else {
        acc.cashSum += e.guide;
        acc.cashN += 1;
      }
    }
    return acc;
  }, [base, extras]);

  // Filas padre (las que cuentan) + hijas (las "ya contadas" de su franja).
  const { parents, childrenBySlot, providers } = useMemo(() => {
    const countedSlots = new Set<string>();
    for (const r of rows) if (r.line.counted) countedSlots.add(r.line.slot);

    const parentRows: Row[] = [];
    const kids = new Map<string, Row[]>();
    for (const r of rows) {
      const key = r.line.slot;
      if (r.line.counted || !countedSlots.has(key)) {
        parentRows.push(r);
      } else {
        const list = kids.get(key);
        if (list) list.push(r);
        else kids.set(key, [r]);
      }
    }

    const names = new Set<string>();
    for (const r of rows)
      if (r.tour.providerName) names.add(r.tour.providerName);
    for (const e of extras) if (e.providerName) names.add(e.providerName);

    return {
      parents: parentRows,
      childrenBySlot: kids,
      providers: [...names].sort((a, b) => a.localeCompare(b, "es")),
    };
  }, [rows, extras]);

  // Si al cambiar de mes el proveedor elegido ya no existe, vuelve a "todos".
  const providerValue = providers.includes(provider) ? provider : ALL_PROVIDERS;

  // Tours + extras con los filtros aplicados, ordenados por fecha (los tours
  // conservan su orden de franja; los extras van tras los tours de su día).
  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];

    for (const row of parents) {
      const { line, tour } = row;
      if (payment !== "all") {
        if (!line.fin.rated) continue;
        if ((payment === "invoice") !== line.fin.invoiced) continue;
      }
      if (
        providerValue !== ALL_PROVIDERS &&
        tour.providerName !== providerValue
      ) {
        continue;
      }
      out.push({ type: "tour", date: tour.date, row });
    }

    for (const extra of extras) {
      if (
        payment !== "all" &&
        (payment === "invoice") !== (extra.payment === "invoice")
      ) {
        continue;
      }
      if (
        providerValue !== ALL_PROVIDERS &&
        extra.providerName !== providerValue
      ) {
        continue;
      }
      out.push({ type: "extra", date: extra.date, extra });
    }

    // Array.sort es estable: a igual fecha se mantiene el orden de arriba.
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [parents, extras, payment, providerValue]);

  const tableTotals = useMemo(() => {
    const acc = { n: 0, extras: 0, share: 0, deliver: 0 };
    for (const item of items) {
      if (item.type === "tour") {
        if (!item.row.line.counted) continue;
        acc.n += 1;
        acc.share += item.row.line.fin.guide;
        acc.deliver += item.row.line.fin.commission ?? 0;
      } else {
        acc.extras += 1;
        acc.share += item.extra.guide;
        acc.deliver += item.extra.commission ?? 0;
      }
    }
    return acc;
  }, [items]);

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const filtersActive = payment !== "all" || providerValue !== ALL_PROVIDERS;

  return {
    error,
    tours,
    paid,
    paymentsFailed,
    payment,
    setPayment,
    setProvider,
    providerValue,
    providers,
    kpis,
    items,
    tableTotals,
    childrenBySlot,
    expanded,
    toggle,
    pickTour,
    resetSlot,
    rowsCount: rows.length,
    extrasCount: extras.length,
    extrasFailed,
    reloadExtras: () => setExtrasReload((n) => n + 1),
    removeExtra,
    modalOpen,
    setModalOpen,
    filtersActive,
  };
}
