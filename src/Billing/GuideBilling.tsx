import { Fragment, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Banknote,
  ChevronRight,
  Euro,
  FileText,
  HandCoins,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { fetchMonthTours, type BillingTour } from "./Services/Billing.adapter";
import {
  fetchCommissionPayments,
  payKey,
} from "./Services/CommissionPayments.adapter";
import {
  deleteBillingExtra,
  fetchBillingExtras,
  type BillingExtra,
} from "./Services/BillingExtra.adapter";
import AddBillingExtraModal from "./AddBillingExtraModal";
import {
  buildMonthBilling,
  type GuideLine,
  type SlotOverrides,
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

type PaymentFilter = "all" | "invoice" | "cash";
const ALL_PROVIDERS = "__all__";

interface Row {
  line: GuideLine;
  tour: BillingTour;
}

// Lo que se pinta en la tabla: un tour o un cobro extra (radios / a mano).
type Item =
  | { type: "tour"; date: string; row: Row }
  | { type: "extra"; date: string; extra: BillingExtra };

// Misma regla que en AdminBilling: una fila guía–tour tiene comisión por
// entregar si cuenta, tiene tarifa y es de efectivo (comisión distinta de
// null). Factura, "Sin tarifa" y "ya contado en otro tour" no se entregan.
const isCollectable = (l: GuideLine) =>
  l.counted && l.fin.rated && l.fin.commission !== null;

// ─── TOUR PRINCIPAL ELEGIDO A MANO ────────────────────────────────────────────
// PROVISIONAL: se guarda solo en este navegador (localStorage). Cuando haya
// tabla en la base de datos (guide_id, date, period, tour_id), solo cambian
// estas dos funciones.
const overridesKey = (guideId: string, month: string) =>
  `billing-slot-overrides:${guideId}:${month}`;

export function loadOverrides(guideId: string, month: string): SlotOverrides {
  try {
    const raw = localStorage.getItem(overridesKey(guideId, month));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveOverrides(guideId: string, month: string, value: SlotOverrides) {
  try {
    localStorage.setItem(overridesKey(guideId, month), JSON.stringify(value));
  } catch {
    // Sin almacenamiento disponible: el cambio vale solo para esta sesión.
  }
}

export default function GuideBilling({
  month,
  guideId,
}: {
  month: string;
  guideId: string;
}) {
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

  // Celdas de una fila (padre o hija). Las hijas van atenuadas y sin importes.
  const renderRow = (
    { line, tour }: Row,
    opts: {
      child?: boolean;
      toggler?: React.ReactNode;
      onPick?: () => void;
    } = {},
  ) => {
    const { fin } = line;
    const muted = line.counted && !opts.child ? "" : "opacity-60";

    // Estado de la comisión que el guía debe entregar (mismos textos y
    // colores que la vista de la administración).
    const collectable = isCollectable(line);
    const isPaid = collectable && paid.has(payKey(line.tourId, line.guideId));

    return (
      <tr
        key={`${tour.id}-${line.role}`}
        className={`${TR_BODY} ${opts.child ? "bg-base-200/40" : ""}`}
      >
        <td
          className={`${TD} whitespace-nowrap font-semibold ${muted} ${
            opts.child ? "pl-9" : ""
          }`}
        >
          <span className="inline-flex items-center gap-1">
            {opts.toggler}
            <span className="capitalize">{formatEntryDate(tour.date)}</span>
            <span className="ml-0.5 text-[10px] font-bold text-base-content/35">
              {tour.period}
            </span>
          </span>
        </td>
        <td className={`${TD} font-mono text-xs text-base-content/60 ${muted}`}>
          {tour.serviceId ?? "—"}
        </td>
        <td className={`${TD} text-base-content/70 ${muted}`}>
          <div>{tour.tourType ?? "—"}</div>
          {tour.city && (
            <div className="text-[11px] text-base-content/40">{tour.city}</div>
          )}
        </td>
        <td className={`${TD} text-base-content/70 ${muted}`}>
          {tour.providerName ?? "—"}
        </td>
        <td className={`${TD} text-base-content/70 ${muted}`}>
          {tour.operatorName ?? "—"}
        </td>

        <td className={`${TD} ${muted}`}>
          <span
            className={`badge badge-sm ${
              line.role === "lead"
                ? "badge-primary badge-outline"
                : "badge-ghost"
            }`}
          >
            {line.role === "lead"
              ? t("tourDetail.roleLead", { defaultValue: "Lead" })
              : t("tourDetail.roleBackup", { defaultValue: "Back-up" })}
          </span>
        </td>

        <td className={`${TD} ${muted}`}>
          {fin.rated ? (
            fin.invoiced ? (
              <span className="badge badge-warning badge-sm font-semibold">
                {t("rates.invoice", { defaultValue: "Factura" })}
              </span>
            ) : (
              <span className="badge badge-success badge-sm font-semibold">
                {t("rates.cash", { defaultValue: "Efectivo" })}
              </span>
            )
          ) : (
            "—"
          )}
        </td>

        {line.counted ? (
          <>
            <td className={`${TD_NUM} font-bold`}>
              {fin.rated ? (
                formatEuro(fin.guide)
              ) : (
                <span className="badge badge-ghost badge-sm">
                  {t("tourDetail.pending", { defaultValue: "Pendiente" })}
                </span>
              )}
            </td>
            <td className={`${TD_NUM} text-base-content/70`}>
              {formatEuroOrDash(fin.commission)}
            </td>
          </>
        ) : (
          <td colSpan={2} className={`${TD} text-right`}>
            <div className="flex flex-col items-end gap-1">
              <span className="text-[11px] font-medium text-amber-600">
                {t("tourDetail.alreadyCounted", {
                  id: line.countedIn ?? "",
                  defaultValue: "Ya contado en {{id}}",
                })}
              </span>
              {opts.onPick && (
                <button
                  type="button"
                  onClick={opts.onPick}
                  className="btn btn-ghost btn-xs rounded-lg"
                >
                  {t("tourDetail.chargeHere", {
                    defaultValue: "Cobrar en este tour",
                  })}
                </button>
              )}
            </div>
          </td>
        )}

        {/* Estado de la comisión a entregar */}
        <td className={TD}>
          {!collectable ? (
            <span className="text-base-content/40">—</span>
          ) : isPaid ? (
            <span className="text-xs font-semibold text-green-700">
              {t("tourDetail.statusPaid", { defaultValue: "Pagada" })}
            </span>
          ) : (
            <span className="text-xs font-semibold text-amber-700">
              {t("tourDetail.statusPending", { defaultValue: "Pendiente" })}
            </span>
          )}
        </td>
      </tr>
    );
  };

  // Fila de un cobro extra (radios o añadido a mano). Siempre suma.
  // Las radios automáticas (tour_radios) con comisión tienen su propio estado
  // de cobro; los extras a mano no tienen seguimiento y muestran "—".
  const renderExtraRow = (extra: BillingExtra) => (
    <tr key={extra.id} className={TR_BODY}>
      <td className={`${TD} whitespace-nowrap font-semibold`}>
        <span className="capitalize">{formatEntryDate(extra.date)}</span>
      </td>
      <td className={`${TD} font-mono text-xs text-base-content/60`}>
        {extra.serviceId ?? "—"}
      </td>
      <td className={`${TD} text-base-content/70`}>
        <div>
          {extra.concept}
          {extra.quantity ? ` ×${extra.quantity}` : ""}
        </div>
        {extra.detail && (
          <div className="text-[11px] text-base-content/40">{extra.detail}</div>
        )}
      </td>
      <td className={`${TD} text-base-content/70`}>
        {extra.providerName ?? "—"}
      </td>
      <td className={`${TD} text-base-content/70`}>
        {extra.operatorName ?? "—"}
      </td>
      <td className={TD}>
        <div className="flex items-center gap-1">
          <span className="badge badge-ghost badge-sm">
            {extra.kind === "radio"
              ? t("extra.badgeRadio", { defaultValue: "Radios" })
              : t("extra.badgeExtra", { defaultValue: "Extra" })}
          </span>
          {extra.deletable && (
            <button
              type="button"
              onClick={() => removeExtra(extra)}
              aria-label={t("extra.delete", { defaultValue: "Eliminar cobro" })}
              className="btn btn-ghost btn-xs btn-square text-base-content/40 hover:text-error"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </td>
      <td className={TD}>
        {extra.payment === "invoice" ? (
          <span className="badge badge-warning badge-sm font-semibold">
            {t("rates.invoice", { defaultValue: "Factura" })}
          </span>
        ) : (
          <span className="badge badge-success badge-sm font-semibold">
            {t("rates.cash", { defaultValue: "Efectivo" })}
          </span>
        )}
      </td>
      <td className={`${TD_NUM} font-bold`}>{formatEuro(extra.guide)}</td>
      <td className={`${TD_NUM} text-base-content/70`}>
        {formatEuroOrDash(extra.commission)}
      </td>
      <td className={TD}>
        {extra.radioId && extra.commission ? (
          extra.commissionPaid ? (
            <span className="text-xs font-semibold text-green-700">
              {t("tourDetail.statusPaid", { defaultValue: "Pagada" })}
            </span>
          ) : (
            <span className="text-xs font-semibold text-amber-700">
              {t("tourDetail.statusPending", { defaultValue: "Pendiente" })}
            </span>
          )
        ) : (
          <span className="text-base-content/40">—</span>
        )}
      </td>
    </tr>
  );

  const filtersActive = payment !== "all" || providerValue !== ALL_PROVIDERS;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      {/* Bloques: 4 en una fila en escritorio, 2×2 en móvil. No dependen de los filtros. */}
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

      <SectionCard
        title={t("tourDetail.title")}
        subtitle={
          t("tourDetail.completedCount", {
            n: tableTotals.n,
            count: tableTotals.n,
            defaultValue: "{{n}} tours realizados",
          }) +
          (tableTotals.extras > 0
            ? ` · ${t("tourDetail.extrasCount", {
                n: tableTotals.extras,
                defaultValue: "{{n}} extras",
              })}`
            : "")
        }
        action={
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:flex-nowrap sm:justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn btn-primary btn-xs h-7 min-h-0 gap-1 rounded-lg"
            >
              <Plus size={12} />
              {t("extra.add", { defaultValue: "Añadir cobro" })}
            </button>

            <select
              className="select select-bordered select-xs h-7 min-h-0 w-auto rounded-lg"
              value={payment}
              onChange={(e) => setPayment(e.target.value as PaymentFilter)}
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
              value={providerValue}
              onChange={(e) => setProvider(e.target.value)}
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
        }
      >
        {extrasFailed && (
          <p className="border-b border-base-content/10 px-4 py-2 text-xs text-warning sm:px-5">
            {t("extra.loadFailed", {
              defaultValue:
                "No se pudieron cargar las radios o los cobros extra. Los tours se muestran con normalidad.",
            })}
          </p>
        )}

        {paymentsFailed && (
          <p className="border-b border-base-content/10 px-4 py-2 text-xs text-warning sm:px-5">
            {t("tourDetail.paymentsLoadFailed", {
              defaultValue:
                "No se pudo cargar el estado de las comisiones: pueden aparecer como pendientes aunque ya estén pagadas.",
            })}
          </p>
        )}

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 opacity-20">
            <span className="text-3xl">📋</span>
            <span className="text-sm">
              {rows.length === 0 && extras.length === 0
                ? t("empty.noTours")
                : t("empty.noResults", {
                    defaultValue: "Ningún tour con estos filtros",
                  })}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-sm">
              <thead>
                <tr className={THEAD_ROW}>
                  <th className={TH_LEFT}>{t("tourDetail.date")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.serviceId")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.tour")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.provider")}</th>
                  <th className={TH_LEFT}>{t("tourDetail.operator")}</th>
                  <th className={TH_LEFT}>
                    {t("tourDetail.role", { defaultValue: "Rol" })}
                  </th>
                  <th className={TH_LEFT}>
                    {t("tourDetail.payment", { defaultValue: "Cobro" })}
                  </th>
                  <th className={TH_RIGHT}>
                    {t("tourDetail.yourShare", { defaultValue: "Tu parte" })}
                  </th>
                  <th className={TH_RIGHT}>
                    {t("tourDetail.toDeliver", { defaultValue: "A entregar" })}
                  </th>
                  <th className={TH_LEFT}>
                    {t("tourDetail.commissionStatus", {
                      defaultValue: "Estado comisión",
                    })}
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  if (item.type === "extra") return renderExtraRow(item.extra);

                  const row = item.row;
                  const key = `${row.tour.id}-${row.line.role}`;
                  const kids = row.line.counted
                    ? (childrenBySlot.get(row.line.slot) ?? [])
                    : [];
                  const open = expanded.has(key);

                  const toggler =
                    kids.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => toggle(key)}
                          aria-expanded={open}
                          aria-label={t("tourDetail.toggleCounted", {
                            defaultValue: "Ver tours ya contados",
                          })}
                          className="btn btn-ghost btn-xs btn-square"
                        >
                          <ChevronRight
                            size={14}
                            className={`transition-transform ${
                              open ? "rotate-90" : ""
                            }`}
                          />
                        </button>
                        <span className="badge badge-ghost badge-xs font-bold">
                          +{kids.length}
                        </span>
                        {row.line.manual && (
                          <button
                            type="button"
                            onClick={() => resetSlot(row.line.slot)}
                            title={t("tourDetail.resetManual", {
                              defaultValue:
                                "Elegido a mano. Volver al automático",
                            })}
                            className="btn btn-ghost btn-xs gap-1 rounded-lg text-primary"
                          >
                            <RotateCcw size={12} />
                            {t("tourDetail.manual", { defaultValue: "Manual" })}
                          </button>
                        )}
                      </>
                    ) : null;

                  return (
                    <Fragment key={key}>
                      {renderRow(row, { toggler })}
                      {open &&
                        kids.map((kid) =>
                          renderRow(kid, {
                            child: true,
                            onPick: () => pickTour(kid.line.slot, kid.tour.id),
                          }),
                        )}
                    </Fragment>
                  );
                })}

                <tr className={TR_TOTAL}>
                  <td colSpan={7} className={TD}>
                    {filtersActive
                      ? t("tourDetail.filteredTotal", {
                          defaultValue: "Total filtrado",
                        })
                      : t("tourDetail.monthlyTotal")}
                  </td>
                  <td className={`${TD_NUM} text-base font-black`}>
                    {formatEuro(tableTotals.share)}
                  </td>
                  <td className={TD_NUM}>{formatEuro(tableTotals.deliver)}</td>
                  <td className={TD} />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <AddBillingExtraModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => setExtrasReload((n) => n + 1)}
        guideId={guideId}
        month={month}
      />
    </div>
  );
}