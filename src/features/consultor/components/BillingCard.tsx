import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import type {
  BillingTour,
  MonthBilling,
} from "../../../shared/domain/billing";
import { formatEntryDate, formatEuro } from "../../../shared/utils/format";
import { billingRange, loadBillingRange, periodTitle } from "../billingData";
import type { BillingRequest, GuideInfo } from "../types";
import MiniKpi from "./MiniKpi";

// Bloque de facturación (mismos números que la vista de Facturación). Admite
// un mes completo o cualquier rango de fechas, y opcionalmente un solo guía.
export default function BillingCard({
  request,
  guides,
}: {
  request: BillingRequest;
  guides: GuideInfo[];
}) {
  const { from, to } = billingRange(request);
  const { guideId } = request;
  const [mb, setMb] = useState<MonthBilling | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(guideId ?? null);

  useEffect(() => {
    let cancelled = false;
    setMb(null);
    setError(null);
    loadBillingRange(from, to)
      .then((r) => !cancelled && setMb(r))
      .catch((err) => {
        console.error(err);
        if (!cancelled)
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo cargar la facturación.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const data = useMemo(() => {
    if (!mb) return null;
    const nameOf = new Map(guides.map((g) => [g.id, g.name]));
    const nameFor = (id: string, tour: BillingTour | undefined) =>
      nameOf.get(id) ??
      (tour?.leadId === id ? tour.leadName : null) ??
      tour?.backups.find((b) => b.id === id)?.name ??
      "Guía";

    const groups = new Map<
      string,
      {
        name: string;
        rows: { tour: BillingTour; pay: number }[];
        total: number;
      }
    >();
    let countedLines = 0;
    let sinTarifaLines = 0;

    for (const l of mb.lines) {
      if (!l.counted) continue;
      if (guideId && l.guideId !== guideId) continue;
      const tour = mb.tourById.get(l.tourId);
      if (!tour) continue;
      const g = groups.get(l.guideId) ?? {
        name: nameFor(l.guideId, tour),
        rows: [],
        total: 0,
      };
      g.rows.push({ tour, pay: l.fin.guide });
      g.total += l.fin.guide;
      groups.set(l.guideId, g);
      countedLines += 1;
      if (!l.fin.rated) sinTarifaLines += 1;
    }

    const providers = new Map<string, number>();
    let facturado = 0;
    let guias = 0;
    let coordinacion = 0;
    let sinTarifaTours = 0;
    for (const tour of mb.tours) {
      const b = mb.bills.get(tour.id);
      if (!b) continue;
      const pn = tour.providerName ?? "Sin proveedor";
      providers.set(pn, (providers.get(pn) ?? 0) + b.total);
      facturado += b.total;
      guias += b.guide;
      coordinacion += b.commission ?? 0;
      if (!b.rated) sinTarifaTours += 1;
    }

    return {
      count: guideId ? countedLines : mb.tours.length,
      sinTarifa: guideId ? sinTarifaLines : sinTarifaTours,
      groups: [...groups.entries()].sort((a, b) => b[1].total - a[1].total),
      providers: [...providers.entries()].sort((a, b) => b[1] - a[1]),
      facturado,
      guias: guideId
        ? [...groups.values()].reduce((s, g) => s + g.total, 0)
        : guias,
      coordinacion,
    };
  }, [mb, guideId, guides]);

  const guideName = guideId ? guides.find((g) => g.id === guideId)?.name : null;
  const title = `${periodTitle(from, to)}${guideName ? ` · ${guideName}` : ""}`;

  return (
    <div className="w-full min-w-0 rounded-2xl border border-base-content/10 bg-base-100 shadow-sm p-3 flex flex-col gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs font-extrabold uppercase tracking-[0.1em] capitalize truncate">
          Facturación · {title}
        </span>
      </div>

      {error ? (
        <p className="text-xs text-error">{error}</p>
      ) : !data ? (
        <div className="flex items-center gap-2 text-xs opacity-50 py-2">
          <Loader2 size={14} className="animate-spin" /> Cargando…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <MiniKpi
              label="Tours realizados"
              value={data.count}
              sub={guideId ? "cobrados" : undefined}
            />
            {guideId ? (
              <MiniKpi label="Pago del periodo" value={formatEuro(data.guias)} />
            ) : (
              <MiniKpi label="Facturado" value={formatEuro(data.facturado)} />
            )}
            {!guideId && (
              <>
                <MiniKpi label="Pago a guías" value={formatEuro(data.guias)} />
                <MiniKpi
                  label="Proveedores"
                  value={formatEuro(data.facturado)}
                />
                <div className="col-span-2">
                  <MiniKpi
                    label="Coordinación"
                    value={formatEuro(data.coordinacion)}
                  />
                </div>
              </>
            )}
          </div>

          {data.sinTarifa > 0 && (
            <p className="text-[11px] text-warning">
              {data.sinTarifa} sin tarifa en el Directorio (cuentan 0 €).
            </p>
          )}

          {data.count === 0 ? (
            <p className="text-xs opacity-50 text-center py-2">
              Sin tours realizados en este periodo.
            </p>
          ) : (
            <div className="flex flex-col rounded-xl border border-base-content/10 overflow-hidden">
              {data.groups.map(([key, g]) => {
                const isOpen = openKey === key;
                return (
                  <div
                    key={key}
                    className="border-b border-base-content/8 last:border-none"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenKey(isOpen ? null : key)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-base-content/[0.03]"
                    >
                      <span className="text-xs font-bold truncate flex-1 min-w-0">
                        {g.name}
                      </span>
                      <span className="text-[10px] opacity-50 shrink-0">
                        {g.rows.length} tours
                      </span>
                      <span className="text-xs font-black shrink-0">
                        {formatEuro(g.total)}
                      </span>
                      <ChevronDown
                        size={14}
                        className={[
                          "shrink-0 opacity-40 transition-transform",
                          isOpen ? "rotate-180" : "",
                        ].join(" ")}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-3 pb-2 flex flex-col gap-1">
                        {g.rows.map(({ tour, pay }) => (
                          <div
                            key={tour.id}
                            className="flex items-start gap-2 text-[11px]"
                          >
                            <span className="opacity-50 w-[72px] shrink-0 capitalize">
                              {formatEntryDate(tour.date)}
                            </span>
                            <span className="min-w-0 flex-1 break-words opacity-80">
                              {tour.tourType ?? "—"}
                              {tour.operatorName
                                ? ` · ${tour.operatorName}`
                                : ""}
                            </span>
                            <span className="font-semibold shrink-0">
                              {formatEuro(pay)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!guideId && data.providers.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-bold uppercase tracking-widest opacity-40">
                Por proveedor
              </span>
              {data.providers.map(([name, total]) => (
                <div key={name} className="flex items-center gap-2 text-[11px]">
                  <span className="min-w-0 flex-1 truncate opacity-80">
                    {name}
                  </span>
                  <span className="font-semibold shrink-0">
                    {formatEuro(total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
