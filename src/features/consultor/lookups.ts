import { loadBillingRange, r2 } from "./billingData";
import { MAX_DETAIL_ROWS, MAX_RADIO_ROWS } from "./constants";
import { monthsBetween, toISODate } from "./dates";
import {
  fetchRadiosForTours,
  fetchToursInRange,
} from "./services/consultor.adapter";
import type { Agenda, LookupRequest } from "./types";

// Consultas bajo demanda (<lookup>). Mila NO accede a la base de datos: pide la
// consulta con una etiqueta, la app la ejecuta aquí (con las reglas de
// facturación vigentes, que viven en el código) y le devuelve el resultado
// para que redacte la respuesta.

async function lookupBilling(
  req: LookupRequest,
  agenda: Agenda,
): Promise<Record<string, unknown>> {
  const mb = await loadBillingRange(req.from, req.to);
  const nameOf = new Map(agenda.guides.map((g) => [g.id, g.name]));
  const today = toISODate(new Date());

  const base: Record<string, unknown> = {
    tipo: "facturacion",
    periodo: { desde: req.from, hasta: req.to },
    criterios:
      "Solo tours realizados (no cancelados; fecha pasada o finalizados). El titular y los back-ups cobran la tarifa, pero cada guía cobra una sola vez por día y franja. Importes con las tarifas actuales del Directorio. 'comision_a_coordinacion_eur' es null cuando el tour se factura.",
  };
  if (req.to >= today) {
    base.aviso =
      "El periodo incluye hoy o fechas futuras: solo cuentan los tours ya realizados.";
  }

  if (req.guideId) {
    const counted = mb.lines.filter(
      (l) => l.counted && l.guideId === req.guideId,
    );
    const skipped = mb.lines.filter(
      (l) => !l.counted && l.guideId === req.guideId,
    );
    const rows = counted.map((l) => {
      const t = mb.tourById.get(l.tourId);
      return {
        fecha: t?.date ?? null,
        franja: t?.period ?? null,
        servicio: t?.serviceId ?? null,
        tour: t?.tourType ?? null,
        ciudad: t?.city ?? null,
        operador: t?.operatorName ?? null,
        proveedor: t?.providerName ?? null,
        rol: l.role === "lead" ? "titular" : `back-up ${l.roleRank}`,
        forma_cobro: l.fin.invoiced ? "factura" : "efectivo",
        tarifa_eur: r2(l.fin.total),
        pago_guia_eur: r2(l.fin.guide),
        comision_a_coordinacion_eur:
          l.fin.commission === null ? null : r2(l.fin.commission),
        sin_tarifa: !l.fin.rated,
      };
    });
    return {
      ...base,
      guia: nameOf.get(req.guideId) ?? "guía",
      tours_cobrados: counted.length,
      pago_guia_total_eur: r2(counted.reduce((s, l) => s + l.fin.guide, 0)),
      comision_a_coordinacion_total_eur: r2(
        counted.reduce((s, l) => s + (l.fin.commission ?? 0), 0),
      ),
      tours_sin_tarifa: counted.filter((l) => !l.fin.rated).length,
      tours_asignados_sin_cobro_por_franja_repetida: skipped.length,
      detalle: rows.slice(0, MAX_DETAIL_ROWS),
      detalle_truncado: rows.length > MAX_DETAIL_ROWS,
    };
  }

  const porGuia = new Map<
    string,
    { tours: number; pago: number; comision: number }
  >();
  for (const l of mb.lines) {
    if (!l.counted) continue;
    const e = porGuia.get(l.guideId) ?? { tours: 0, pago: 0, comision: 0 };
    e.tours += 1;
    e.pago += l.fin.guide;
    e.comision += l.fin.commission ?? 0;
    porGuia.set(l.guideId, e);
  }
  const bills = [...mb.bills.values()];
  return {
    ...base,
    tours_realizados: mb.tours.length,
    tours_sin_tarifa: bills.filter((b) => !b.rated).length,
    totales_eur: {
      facturado: r2(bills.reduce((s, b) => s + b.total, 0)),
      pago_a_guias: r2(bills.reduce((s, b) => s + b.guide, 0)),
      coordinacion: r2(bills.reduce((s, b) => s + (b.commission ?? 0), 0)),
    },
    por_guia: [...porGuia.entries()]
      .sort((a, b) => b[1].pago - a[1].pago)
      .slice(0, 60)
      .map(([id, v]) => ({
        guia: nameOf.get(id) ?? "guía desconocido",
        tours: v.tours,
        pago_guia_eur: r2(v.pago),
        comision_a_coordinacion_eur: r2(v.comision),
      })),
  };
}

async function lookupRadios(
  req: LookupRequest,
  agenda: Agenda,
): Promise<Record<string, unknown>> {
  monthsBetween(req.from, req.to); // solo valida el máximo de meses

  const tours = await fetchToursInRange(req.from, req.to);
  const radios = await fetchRadiosForTours([...tours.keys()], req.guideId);

  const nameOf = new Map(agenda.guides.map((g) => [g.id, g.name]));
  const detail = radios
    .map((r) => {
      const t = tours.get(r.tour_id);
      return {
        fecha: t?.date ?? "",
        guia: nameOf.get(r.guide_id) ?? "guía desconocido",
        cantidad: r.quantity,
        forma_pago: r.payment,
        tour: t?.tour_type ?? null,
        servicio: t?.service_id ?? null,
        guide_id: r.guide_id,
      };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const porGuia = new Map<
    string,
    { guia: string; radios: number; alquileres: number; fechas: Set<string> }
  >();
  for (const d of detail) {
    const e = porGuia.get(d.guide_id) ?? {
      guia: d.guia,
      radios: 0,
      alquileres: 0,
      fechas: new Set<string>(),
    };
    e.radios += d.cantidad;
    e.alquileres += 1;
    e.fechas.add(d.fecha);
    porGuia.set(d.guide_id, e);
  }

  return {
    tipo: "radios",
    periodo: { desde: req.from, hasta: req.to },
    criterios:
      "Alquileres de radios registrados en los tours del periodo (sin cancelados). La fecha es la del tour. 'forma_pago' es el valor guardado tal cual. No incluye importes.",
    total_radios: detail.reduce((s, d) => s + d.cantidad, 0),
    total_alquileres: detail.length,
    por_guia: [...porGuia.values()]
      .sort((a, b) => b.radios - a.radios)
      .map((e) => ({
        guia: e.guia,
        radios: e.radios,
        alquileres: e.alquileres,
        dias_distintos: e.fechas.size,
        fechas: [...e.fechas].sort().slice(0, 31),
      })),
    detalle: detail
      .slice(0, MAX_RADIO_ROWS)
      .map(({ guide_id: _g, ...rest }) => rest),
    detalle_truncado: detail.length > MAX_RADIO_ROWS,
  };
}

export async function runLookup(
  req: LookupRequest,
  agenda: Agenda,
): Promise<Record<string, unknown>> {
  try {
    if (req.guideId && !agenda.guides.some((g) => g.id === req.guideId)) {
      return { tipo: req.type, error: "No encuentro a ese guía." };
    }
    return req.type === "billing"
      ? await lookupBilling(req, agenda)
      : await lookupRadios(req, agenda);
  } catch (e) {
    return {
      tipo: req.type,
      error: e instanceof Error ? e.message : "No se pudo hacer la consulta.",
    };
  }
}
