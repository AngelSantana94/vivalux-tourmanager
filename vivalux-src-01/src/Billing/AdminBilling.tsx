import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Undo2,
  AlertTriangle,
  Calendar,
  Check,
  Euro,
  Plus,
  Users,
  Wallet,
} from "lucide-react";
import { fetchMonthTours, type BillingTour } from "./Services/Billing.adapter";
import {
  fetchCommissionPayments,
  markCommissionPaid,
  markCommissionPending,
  payKey,
} from "./Services/CommissionPayments.adapter";
import {
  fetchMonthRadios,
  type MonthRadio,
} from "./Services/BillingExtra.adapter";
import {
  buildMonthBilling,
  getRadioRate,
  type GuideLine,
  type TourBilling,
} from "./BillingRules";
import {
  KPICard,
  SectionCard,
  TD,
  TD_NUM,
  TH_LEFT,
  TH_RIGHT,
  THEAD_ROW,
  TR_BODY,
  TR_TOTAL,
  formatEntryDate,
  formatEuro,
  formatEuroOrDash,
} from "./BillingBlocks";
import OperatorRatesTable from "./OperatorRateStable";
import ProviderCharts from "./BillingCharts";

// ─── TIPOS Y HELPERS ──────────────────────────────────────────────────────────

// Sumas de una fila de la tabla proveedor → operador.
// `commission`, `collected` y `pending` son null mientras no haya nada que
// mostrar (operador con factura o sin comisión por cobrar).
interface Sums {
  tours: number;
  total: number;
  guide: number;
  commission: number | null;
  collected: number | null;
  pending: number | null;
}

interface OperatorRow extends Sums {
  key: string;
  name: string;
}

interface ProviderGroup extends Sums {
  key: string;
  name: string;
  hasProvider: boolean;
  operators: OperatorRow[];
}

const emptySums = (): Sums => ({
  tours: 0,
  total: 0,
  guide: 0,
  commission: null,
  collected: null,
  pending: null,
});

const addNullable = (a: number | null, b: number | null): number | null =>
  b === null ? a : (a ?? 0) + b;

function addTo(target: Sums, add: Sums) {
  target.tours += add.tours;
  target.total += add.total;
  target.guide += add.guide;
  target.commission = addNullable(target.commission, add.commission);
  target.collected = addNullable(target.collected, add.collected);
  target.pending = addNullable(target.pending, add.pending);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// Una fila guía–tour tiene comisión por cobrar si cuenta, tiene tarifa y es
// de efectivo (comisión distinta de null). Factura, "Sin tarifa" y "ya contado
// en otro tour" no se cobran.
const isCollectable = (l: GuideLine) =>
  l.counted && l.fin.rated && l.fin.commission !== null;

// Alquiler de radios de un guía en un tour, con sus importes ya calculados.
// Forma parte de las ganancias del tour (suma en totales y KPIs), pero todavía
// no tiene seguimiento de cobro de comisión.
interface RadioLine {
  id: string;
  tour: BillingTour;
  guideName: string | null;
  quantity: number;
  invoiced: boolean;
  total: number;
  guide: number;
  commission: number | null;
}

// Una fila de la tabla de detalle: un guía en un tour, el tour solo (si no
// tiene a nadie asignado) o un alquiler de radios de ese tour.
interface DetailRow {
  key: string;
  tour: BillingTour;
  bill: TourBilling;
  line: GuideLine | null;
  radio: RadioLine | null;
  /** Primera fila del tour: lleva la línea gruesa de separación. */
  first: boolean;
}

function guideNameOf(tour: BillingTour, guideId: string): string | null {
  if (tour.leadId === guideId) return tour.leadName;
  return tour.backups.find((b) => b.id === guideId)?.name ?? null;
}

// ─── COMPONENTE ───────────────────────────────────────────────────────────────

export default function AdminBilling({ month }: { month: string }) {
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

  if (error) {
    return (
      <div className="flex h-40 items-center justify-center px-4">
        <span className="text-center text-sm text-error">{error}</span>
      </div>
    );
  }

  if (!tours) {
    return (
      <div className="flex h-40 items-center justify-center gap-3 opacity-30">
        <span className="loading loading-spinner loading-sm" />
        <span className="text-sm">{t("loading.loadingData")}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      {/* Error al marcar un cobro */}
      {actionError && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-300/60 bg-red-50 px-4 py-3 text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 break-words text-sm">{actionError}</p>
        </div>
      )}

      {/* Las radios no se pudieron leer */}
      {radiosFailed && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 break-words text-sm">
            {t("warnings.radiosFailed", {
              defaultValue:
                "No se pudieron cargar las radios del mes: los importes que ves no las incluyen.",
            })}
          </p>
        </div>
      )}

      {/* Tours sin tarifa */}
      {totals.unrated > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">
              {t("warnings.unrated", {
                n: totals.unrated,
                defaultValue: "{{n}} tours sin tarifa",
              })}
            </p>
            <p className="mt-0.5 break-words text-xs opacity-80">
              {unrated
                .slice(0, 6)
                .map(([label, n]) => `${label} (${n})`)
                .join(" · ")}
              {unrated.length > 6 ? " …" : ""}
            </p>
            <p className="mt-1 text-xs opacity-70">
              {t("warnings.unratedHelp", {
                defaultValue:
                  "No cuentan en los importes. Revisa el nombre del operador o el tipo de tour.",
              })}
            </p>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KPICard
          label={t("kpis.toursCompleted")}
          value={totals.tours}
          icon={Calendar}
        />
        <KPICard
          label={t("kpis.totalAmount", { defaultValue: "Importe total" })}
          value={formatEuro(totals.total)}
          sub={t("kpis.totalAmountHint", {
            defaultValue: "Efectivo y facturas",
          })}
          icon={Euro}
        />
        <KPICard
          label={t("kpis.guideShare", { defaultValue: "Parte de los guías" })}
          value={formatEuro(totals.guide)}
          sub={t("kpis.guideShareHint", {
            defaultValue: "Lo que recibe cada guía",
          })}
          icon={Users}
        />
        <KPICard
          label={t("kpis.commission", { defaultValue: "Comisión" })}
          value={formatEuro(totals.commission)}
          sub={t("kpis.commissionHint", {
            defaultValue: "A entregar por los guías en efectivo",
          })}
          icon={Wallet}
        />
      </div>

      {/* Por proveedor y operador */}
      {groups.length > 0 && (
        <SectionCard
          title={t("provider.title", {
            defaultValue: "Por proveedor y operador",
          })}
          action={
            <div className="join">
              {(["table", "chart"] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={providerView === view}
                  onClick={() => setProviderView(view)}
                  className={`btn btn-xs join-item ${
                    providerView === view ? "btn-active" : ""
                  }`}
                >
                  {view === "table"
                    ? t("provider.viewTable", { defaultValue: "Tabla" })
                    : t("provider.viewChart", { defaultValue: "Gráfico" })}
                </button>
              ))}
            </div>
          }
        >
          {providerView === "chart" ? (
            <ProviderCharts groups={groups} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className={TH_LEFT}>
                      {t("provider.name", {
                        defaultValue: "Proveedor / Operador",
                      })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("operator.tours", { defaultValue: "Tours" })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("operator.amount", { defaultValue: "Importe" })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("operator.guideShare", {
                        defaultValue: "Parte guías",
                      })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("operator.commission", { defaultValue: "Comisión" })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("operator.collected", { defaultValue: "Cobrado" })}
                    </th>
                    <th className={TH_RIGHT}>
                      {t("operator.pending", { defaultValue: "Pendiente" })}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => (
                    <Fragment key={group.key}>
                      {/* Cabecera del proveedor, con sus totales */}
                      <tr className="border-y border-base-content/10 bg-base-200/50 font-bold">
                        <td className={TD}>{group.name}</td>
                        <td className={TD_NUM}>{group.tours}</td>
                        <td className={TD_NUM}>{formatEuro(group.total)}</td>
                        <td className={TD_NUM}>{formatEuro(group.guide)}</td>
                        <td className={TD_NUM}>
                          {formatEuroOrDash(group.commission)}
                        </td>
                        <td className={`${TD_NUM} text-green-700`}>
                          {formatEuroOrDash(group.collected)}
                        </td>
                        <td
                          className={`${TD_NUM} ${
                            group.pending ? "text-amber-700" : ""
                          }`}
                        >
                          {formatEuroOrDash(group.pending)}
                        </td>
                      </tr>

                      {/* Sus operadores */}
                      {group.operators.map((op) => (
                        <tr key={op.key} className={TR_BODY}>
                          <td className={`${TD} pl-6 font-semibold sm:pl-8`}>
                            {op.name}
                          </td>
                          <td className={`${TD_NUM} text-base-content/70`}>
                            {op.tours}
                          </td>
                          <td className={`${TD_NUM} font-bold`}>
                            {formatEuro(op.total)}
                          </td>
                          <td className={`${TD_NUM} text-base-content/70`}>
                            {formatEuro(op.guide)}
                          </td>
                          <td className={`${TD_NUM} text-base-content/70`}>
                            {formatEuroOrDash(op.commission)}
                          </td>
                          <td className={`${TD_NUM} text-green-700`}>
                            {formatEuroOrDash(op.collected)}
                          </td>
                          <td
                            className={`${TD_NUM} ${
                              op.pending
                                ? "font-semibold text-amber-700"
                                : "text-base-content/70"
                            }`}
                          >
                            {formatEuroOrDash(op.pending)}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {/* Detalle por tour: una fila por guía y, debajo, las radios del tour */}
      <SectionCard
        title={t("tourDetail.title")}
        subtitle={
          radioLines.length > 0
            ? t("tourDetail.radiosIncluded", {
                n: radioLines.length,
                defaultValue: "Incluye {{n}} alquileres de radios",
              })
            : undefined
        }
        action={
          <button
            type="button"
            disabled
            title={t("tourDetail.manualTourDisabled")}
            className="btn btn-sm gap-2 border-none bg-base-content font-semibold text-base-100 disabled:opacity-30"
          >
            <Plus size={14} />
            {t("tourDetail.addTourManually")}
          </button>
        }
      >
        {detailRows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 opacity-20">
            <span className="text-3xl">📋</span>
            <span className="text-sm">{t("empty.noTours")}</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1280px] text-sm">
              <thead>
                <tr className={THEAD_ROW}>
                  <th className={TH_LEFT}>{t("tourDetail.date")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.serviceId")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.tour")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.provider")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.operator")}</th>
                  <th className={TH_LEFT}>
                    {t("tourDetail.guide", { defaultValue: "Guía" })}
                  </th>
                  <th className={TH_RIGHT}>{t("tourDetail.totalTour")}</th>
                  <th className={TH_RIGHT}>
                    {t("tourDetail.guideShare", {
                      defaultValue: "Parte guías",
                    })}
                  </th>
                  <th className={TH_RIGHT}>
                    {t("tourDetail.commission", { defaultValue: "Comisión" })}
                  </th>
                  <th className={TH_LEFT}>
                    {t("tourDetail.commissionStatus", {
                      defaultValue: "Estado comisión",
                    })}
                  </th>
                  <th className={TH_LEFT}>
                    {t("tourDetail.action", { defaultValue: "Acción" })}
                  </th>
                </tr>
              </thead>
              <tbody>
                {detailRows.map(({ key, tour, bill, line, radio, first }) => {
                  // ── Fila de alquiler de radios ──
                  // Sin acción ni estado de comisión: todavía no hay regla de
                  // cobro de comisión para las radios.
                  if (radio) {
                    return (
                      <tr
                        key={key}
                        className="border-t border-base-content/5 bg-base-200/40 hover:bg-base-content/[0.02]"
                      >
                        <td
                          className={`${TD} whitespace-nowrap pl-6 text-base-content/60`}
                        >
                          <span className="capitalize">
                            {formatEntryDate(tour.date)}
                          </span>
                          <span className="ml-1.5 text-[10px] font-bold text-base-content/35">
                            {tour.period}
                          </span>
                        </td>
                        <td
                          className={`${TD} font-mono text-xs text-base-content/60`}
                        >
                          {tour.serviceId ?? "—"}
                        </td>
                        <td className={`${TD} text-base-content/70`}>
                          <div>
                            {t("tourDetail.radioRental", {
                              defaultValue: "Alquiler de radios",
                            })}
                            {` ×${radio.quantity}`}
                          </div>
                        </td>
                        <td className={`${TD} text-base-content/70`}>
                          {tour.providerName ?? "—"}
                        </td>
                        <td className={`${TD} text-base-content/70`}>
                          {tour.operatorName ?? "—"}
                        </td>
                        <td className={`${TD} text-base-content/70`}>
                          <div>{radio.guideName ?? "—"}</div>
                          <div className="text-[11px] text-base-content/40">
                            {t("tourDetail.radios", { defaultValue: "Radios" })}
                          </div>
                        </td>
                        <td className={`${TD_NUM} font-bold`}>
                          <div className="flex flex-col items-end gap-0.5">
                            {formatEuro(radio.total)}
                            <span className="badge badge-ghost badge-xs">
                              {radio.invoiced
                                ? t("rates.invoice", {
                                    defaultValue: "Factura",
                                  })
                                : t("rates.cash", { defaultValue: "Efectivo" })}
                            </span>
                          </div>
                        </td>
                        <td className={`${TD_NUM} text-base-content/70`}>
                          {formatEuro(radio.guide)}
                        </td>
                        <td className={`${TD_NUM} text-base-content/70`}>
                          {formatEuroOrDash(radio.commission)}
                        </td>
                        <td className={TD}>
                          <span className="text-base-content/40">—</span>
                        </td>
                        <td className={TD}>
                          <span className="text-base-content/40">—</span>
                        </td>
                      </tr>
                    );
                  }

                  // Sin guía asignado el tour se cuenta una vez (como antes).
                  const shown = line ? line.counted : true;
                  const rated = line ? line.fin.rated : bill.rated;
                  const invoiced = line ? line.fin.invoiced : bill.invoiced;
                  const total = line ? line.fin.total : bill.total;
                  const guideShare = line ? line.fin.guide : bill.guide;
                  const commission = line
                    ? line.fin.commission
                    : bill.commission;

                  const collectable = line !== null && isCollectable(line);
                  const payment = line ? payKey(line.tourId, line.guideId) : "";
                  const isPaid = collectable && paid.has(payment);
                  const isSaving = collectable && saving.has(payment);

                  const name = line
                    ? (guideNameOf(tour, line.guideId) ??
                      t("tourDetail.backup", { defaultValue: "Back-up" }))
                    : t("tourDetail.noGuide");

                  return (
                    <tr
                      key={key}
                      className={`hover:bg-base-content/[0.02] ${
                        first
                          ? "border-t-2 border-base-content/15"
                          : "border-t border-base-content/5"
                      }`}
                    >
                      <td className={`${TD} whitespace-nowrap font-semibold`}>
                        <span className="capitalize">
                          {formatEntryDate(tour.date)}
                        </span>
                        <span className="ml-1.5 text-[10px] font-bold text-base-content/35">
                          {tour.period}
                        </span>
                      </td>
                      <td
                        className={`${TD} font-mono text-xs text-base-content/60`}
                      >
                        {tour.serviceId ?? "—"}
                      </td>
                      <td className={`${TD} text-base-content/70`}>
                        <div>{tour.tourType ?? "—"}</div>
                        {tour.city && (
                          <div className="text-[11px] text-base-content/40">
                            {tour.city}
                          </div>
                        )}
                      </td>
                      <td className={`${TD} text-base-content/70`}>
                        {tour.providerName ?? "—"}
                      </td>
                      <td className={`${TD} text-base-content/70`}>
                        {tour.operatorName ?? "—"}
                      </td>

                      {/* Guía de esta fila (lead o back-up) */}
                      <td className={`${TD} text-base-content/70`}>
                        <div>{name}</div>
                        {line && (
                          <div className="text-[11px] text-base-content/40">
                            {line.role === "lead"
                              ? t("tourDetail.lead", { defaultValue: "Lead" })
                              : t("tourDetail.backupN", {
                                  n: line.roleRank,
                                  defaultValue: "Back-up {{n}}",
                                })}
                          </div>
                        )}
                        {line && !line.counted && (
                          <div className="mt-0.5 text-[11px] font-medium text-amber-600">
                            {t("tourDetail.countedIn", {
                              id: line.countedIn ?? "—",
                              defaultValue: "Ya contado en {{id}}",
                            })}
                          </div>
                        )}
                      </td>

                      {/* Importe */}
                      <td className={`${TD_NUM} font-bold`}>
                        {!shown ? (
                          <span className="font-normal text-base-content/40">
                            —
                          </span>
                        ) : rated ? (
                          <div className="flex flex-col items-end gap-0.5">
                            {formatEuro(total)}
                            <span className="badge badge-ghost badge-xs">
                              {invoiced
                                ? t("rates.invoice", {
                                    defaultValue: "Factura",
                                  })
                                : t("rates.cash", { defaultValue: "Efectivo" })}
                            </span>
                          </div>
                        ) : (
                          <span className="badge badge-warning badge-sm">
                            {t("tourDetail.noRate", {
                              defaultValue: "Sin tarifa",
                            })}
                          </span>
                        )}
                      </td>
                      <td className={`${TD_NUM} text-base-content/70`}>
                        {shown && rated ? formatEuro(guideShare) : "—"}
                      </td>
                      <td className={`${TD_NUM} text-base-content/70`}>
                        {shown && rated ? formatEuroOrDash(commission) : "—"}
                      </td>

                      {/* Estado de la comisión */}
                      <td className={TD}>
                        {!collectable ? (
                          <span className="text-base-content/40">—</span>
                        ) : isPaid ? (
                          <span className="text-xs font-semibold text-green-700">
                            {t("tourDetail.statusPaid", {
                              defaultValue: "Pagada",
                            })}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-amber-700">
                            {t("tourDetail.statusPending", {
                              defaultValue: "Pendiente",
                            })}
                          </span>
                        )}
                      </td>

                      {/* Acción: Cobrar ⇄ Cobrado (con deshacer) */}
                      <td className={TD}>
                        {!collectable || !line ? (
                          <span className="text-base-content/40">—</span>
                        ) : isPaid ? (
                          <div className="flex items-center gap-1.5">
                            <span className="badge badge-success gap-1 whitespace-nowrap font-semibold">
                              <Check size={12} strokeWidth={3} />
                              {t("tourDetail.collected", {
                                defaultValue: "Cobrado",
                              })}
                            </span>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    t("tourDetail.undoConfirm", {
                                      defaultValue:
                                        "¿Volver esta comisión a pendiente?",
                                    }),
                                  )
                                ) {
                                  setCollected(
                                    line.tourId,
                                    line.guideId,
                                    false,
                                  );
                                }
                              }}
                              title={t("tourDetail.undo", {
                                defaultValue: "Deshacer cobro",
                              })}
                              aria-label={t("tourDetail.undo", {
                                defaultValue: "Deshacer cobro",
                              })}
                              className="btn btn-ghost btn-xs btn-square"
                            >
                              {isSaving ? (
                                <span className="loading loading-spinner loading-xs" />
                              ) : (
                                <Undo2 size={14} />
                              )}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              setCollected(line.tourId, line.guideId, true)
                            }
                            className="btn btn-warning btn-xs whitespace-nowrap font-semibold"
                          >
                            {isSaving && (
                              <span className="loading loading-spinner loading-xs" />
                            )}
                            {t("tourDetail.collect", {
                              defaultValue: "Cobrar",
                            })}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                <tr className={TR_TOTAL}>
                  <td colSpan={6} className={TD}>
                    {t("tourDetail.monthlyTotal")}
                  </td>
                  <td className={TD_NUM}>{formatEuro(totals.total)}</td>
                  <td className={TD_NUM}>{formatEuro(totals.guide)}</td>
                  <td className={TD_NUM}>{formatEuro(totals.commission)}</td>
                  <td colSpan={2} className={TD} />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Tarifas por operador (solo lectura) */}
      <OperatorRatesTable />
    </div>
  );
}
