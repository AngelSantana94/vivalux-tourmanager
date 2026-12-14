import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildMonthBilling,
  getRadioRate,
  type BillingTour,
  type GuideLine,
} from "../../../shared/domain/billing";
import { fetchMonthTours } from "../../../shared/domain/billing";
import {
  fetchCommissionPayments,
  markCommissionPaid,
  markCommissionPending,
  payKey,
} from "../services/commissionPayments.adapter";
import {
  fetchMonthRadios,
  type MonthRadio,
} from "../services/billingExtra.adapter";
import { isCollectable } from "../utils";
import type {
  DetailRow,
  OperatorRow,
  ProviderGroup,
  RadioLine,
  Sums,
} from "./types";
import { addNullable, addTo, emptySums, round2 } from "./helpers";

// Estado y cálculos de la vista de la administración: carga los tours y las
// radios del mes, marca cobros y calcula totales, tabla por proveedor y detalle.
export function useAdminBilling(month: string) {
  const { t } = useTranslation("billing");
  const [tours, setTours] = useState<BillingTour[] | null>(null);
  const [radios, setRadios] = useState<MonthRadio[]>([]);
  const [radiosFailed, setRadiosFailed] = useState(false);
  const [paid, setPaid] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [providerView, setProviderView] = useState<"table" | "chart">("table");

  // Guarda síncrona contra dobles clics: el estado de React se actualiza
  // después del clic, el ref al instante.
  const savingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    setTours(null);
    setRadios([]);
    setRadiosFailed(false);
    setPaid(new Set());
    setError(null);
    setActionError(null);

    fetchMonthTours(month)
      .then(async (result) => {
        // Las radios se leen aparte y nunca bloquean la vista: si fallan, se
        // muestran los tours igualmente y se avisa.
        const [payments, radiosResult] = await Promise.all([
          fetchCommissionPayments(result.map((r) => r.id)),
          fetchMonthRadios(month).then(
            (items) => ({ items, failed: false }),
            (err) => {
              console.warn("No se pudieron leer las radios del mes:", err);
              return { items: [] as MonthRadio[], failed: true };
            },
          ),
        ]);
        if (cancelled) return;
        setPaid(payments);
        setRadios(radiosResult.items);
        setRadiosFailed(radiosResult.failed);
        setTours(result);
      })
      .catch((err) => {
        console.error("Error cargando facturación:", err);
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : t("errors.loadBilling"),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [month, t]);

  async function setCollected(
    tourId: string,
    guideId: string,
    collected: boolean,
  ) {
    const key = payKey(tourId, guideId);
    if (savingRef.current.has(key) || paid.has(key) === collected) return;

    savingRef.current.add(key);
    setSaving(new Set(savingRef.current));
    setActionError(null);

    try {
      if (collected) await markCommissionPaid(tourId, guideId);
      else await markCommissionPending(tourId, guideId);

      setPaid((prev) => {
        const next = new Set(prev);
        if (collected) next.add(key);
        else next.delete(key);
        return next;
      });
    } catch (err) {
      console.error("Error actualizando cobro:", err);
      setActionError(
        err instanceof Error
          ? err.message
          : t("errors.markPaid", {
              defaultValue:
                "No se pudo actualizar el cobro. Inténtalo de nuevo.",
            }),
      );
    } finally {
      savingRef.current.delete(key);
      setSaving(new Set(savingRef.current));
    }
  }

  // El modelo del mes: los importes de cada tour solo incluyen a los guías que
  // cobran en él (un guía con varios tours el mismo día y franja cobra una vez).
  const model = useMemo(() => buildMonthBilling(tours ?? []), [tours]);

  // Radios del mes con sus importes. Se calculan con la tarifa de radio del
  // operador del tour y el tipo de cobro de cada alquiler (igual que en la
  // vista de cada guía). Solo se muestran las de tours que están en el mes
  // (mismo criterio de tour pasado o finalizado y no cancelado).
  const { radioLines, radiosByTour } = useMemo(() => {
    const lines: RadioLine[] = [];
    const byTour = new Map<string, RadioLine[]>();

    for (const r of radios) {
      const tour = model.tourById.get(r.tourId);
      if (!tour) continue;

      const invoiced = r.payment === "invoice";
      const rate = getRadioRate(tour.operatorId, invoiced);
      const line: RadioLine = {
        id: r.id,
        tour,
        guideName: r.guideName,
        quantity: r.quantity,
        invoiced,
        total: round2(r.quantity * rate.price),
        guide: round2(r.quantity * rate.guide),
        commission:
          !invoiced && rate.commission > 0
            ? round2(r.quantity * rate.commission)
            : null,
      };

      lines.push(line);
      const list = byTour.get(tour.id);
      if (list) list.push(line);
      else byTour.set(tour.id, [line]);
    }

    return { radioLines: lines, radiosByTour: byTour };
  }, [radios, model]);

  // Filas del detalle: por cada tour, una por guía (lead primero, luego
  // back-ups) y después sus alquileres de radios.
  const { detailRows, linesByTour } = useMemo(() => {
    const byTour = new Map<string, GuideLine[]>();
    for (const line of model.lines) {
      const list = byTour.get(line.tourId);
      if (list) list.push(line);
      else byTour.set(line.tourId, [line]);
    }

    const out: DetailRow[] = [];
    for (const tour of model.tours) {
      const bill = model.bills.get(tour.id)!;
      const lines = byTour.get(tour.id) ?? [];

      if (lines.length === 0) {
        out.push({
          key: tour.id,
          tour,
          bill,
          line: null,
          radio: null,
          first: true,
        });
      } else {
        lines.forEach((line, i) =>
          out.push({
            key: `${tour.id}|${line.guideId}`,
            tour,
            bill,
            line,
            radio: null,
            first: i === 0,
          }),
        );
      }

      for (const radio of radiosByTour.get(tour.id) ?? []) {
        out.push({
          key: `radio|${radio.id}`,
          tour,
          bill,
          line: null,
          radio,
          first: false,
        });
      }
    }

    return { detailRows: out, linesByTour: byTour };
  }, [model, radiosByTour]);

  // Totales, avisos y tabla proveedor → operador. Las radios suman en los
  // importes, en la parte de los guías y en la comisión (son ganancias del
  // tour); no cuentan como tour realizado ni entran en Cobrado / Pendiente.
  const { totals, groups, unrated } = useMemo(() => {
    const noOperator = t("operator.noOperator", {
      defaultValue: "Sin operador",
    });
    const noProvider = t("provider.noProvider", {
      defaultValue: "Sin proveedor",
    });

    const sums = { tours: 0, total: 0, guide: 0, commission: 0, unrated: 0 };
    const providers = new Map<
      string,
      { group: ProviderGroup; ops: Map<string, OperatorRow> }
    >();
    const missing = new Map<string, number>();

    for (const tour of model.tours) {
      const bill = model.bills.get(tour.id)!;

      // Radios de este tour.
      let radioTotal = 0;
      let radioGuide = 0;
      let radioCommission: number | null = null;
      for (const r of radiosByTour.get(tour.id) ?? []) {
        radioTotal += r.total;
        radioGuide += r.guide;
        radioCommission = addNullable(radioCommission, r.commission);
      }

      sums.tours += 1;
      sums.total += bill.total + radioTotal;
      sums.guide += bill.guide + radioGuide;
      sums.commission += (bill.commission ?? 0) + (radioCommission ?? 0);
      sums.unrated += bill.rated ? 0 : 1;

      // Cobrado / pendiente de este tour: solo los guías con comisión por cobrar.
      let collected: number | null = null;
      let pending: number | null = null;
      for (const line of linesByTour.get(tour.id) ?? []) {
        if (!isCollectable(line)) continue;
        const amount = line.fin.commission as number;
        if (paid.has(payKey(line.tourId, line.guideId))) {
          collected = (collected ?? 0) + amount;
          pending = pending ?? 0;
        } else {
          pending = (pending ?? 0) + amount;
          collected = collected ?? 0;
        }
      }

      const add: Sums = {
        tours: 1,
        total: bill.total + radioTotal,
        guide: bill.guide + radioGuide,
        commission: addNullable(bill.commission, radioCommission),
        collected,
        pending,
      };

      const providerKey = tour.providerId ?? "none";
      let entry = providers.get(providerKey);
      if (!entry) {
        entry = {
          group: {
            ...emptySums(),
            key: providerKey,
            name: tour.providerName ?? noProvider,
            hasProvider: tour.providerId !== null,
            operators: [],
          },
          ops: new Map(),
        };
        providers.set(providerKey, entry);
      }

      const opKey = tour.operatorId ?? tour.operatorName ?? "none";
      let op = entry.ops.get(opKey);
      if (!op) {
        op = {
          ...emptySums(),
          key: opKey,
          name: tour.operatorName ?? noOperator,
        };
        entry.ops.set(opKey, op);
      }

      addTo(op, add);
      addTo(entry.group, add);

      if (!bill.rated) {
        const label = [
          tour.operatorName ?? noOperator,
          tour.tourType,
          tour.city,
        ]
          .filter(Boolean)
          .join(" · ");
        missing.set(label, (missing.get(label) ?? 0) + 1);
      }
    }

    const sortByVolume = <T extends { tours: number; name: string }>(
      a: T,
      b: T,
    ) => b.tours - a.tours || a.name.localeCompare(b.name, "es");

    const list = [...providers.values()].map(({ group, ops }) => ({
      ...group,
      operators: [...ops.values()].sort(sortByVolume),
    }));

    // "Sin proveedor" siempre al final.
    list.sort(
      (a, b) =>
        Number(!a.hasProvider) - Number(!b.hasProvider) || sortByVolume(a, b),
    );

    return {
      totals: sums,
      groups: list,
      unrated: [...missing.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [model, linesByTour, radiosByTour, paid, t]);

  return {
    error,
    tours,
    actionError,
    radiosFailed,
    totals,
    unrated,
    groups,
    radioLines,
    detailRows,
    paid,
    saving,
    providerView,
    setProviderView,
    setCollected,
  };
}
