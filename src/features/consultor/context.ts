import { fetchTours, isTourWithoutGuide } from "../../shared/domain/tours";
import { busyGuideIds, dayOf, marksAvailableFor } from "./agenda";
import { ensureRates, loadMonthCached, summarizeBilling } from "./billingData";
import { FUTURE_DAYS, PAST_DAYS } from "./constants";
import { monthKey, toISODate } from "./dates";
import { fetchAssistantExtras } from "./services/assistant.adapter";
import { fetchAllAvailability, fetchGuides } from "./services/consultor.adapter";
import type { Agenda, AvailMap } from "./types";

// Construye lo que Mila "sabe" al abrirse: el JSON que va en el system prompt
// y la agenda (tours, guías, disponibilidad) que usan las tarjetas.
// Todo lo que se pueda calcular en código se calcula aquí: el modelo no debe
// restar ni sumar a mano.
export async function loadContext(): Promise<{ json: string; agenda: Agenda }> {
  const start = new Date();
  start.setDate(start.getDate() - PAST_DAYS);
  const end = new Date();
  end.setDate(end.getDate() + FUTURE_DAYS);
  const startISO = toISODate(start);
  const endISO = toISODate(end);

  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const curMonth = monthKey(now);
  const prevMonth = monthKey(prev);

  const [toursR, guidesR, availR, billCurR, billPrevR, ratesR] =
    await Promise.allSettled([
      fetchTours(),
      fetchGuides(),
      fetchAllAvailability(startISO, endISO),
      loadMonthCached(curMonth),
      loadMonthCached(prevMonth),
      ensureRates(),
    ]);

  const events =
    toursR.status === "fulfilled"
      ? toursR.value.filter((e) => {
          const d = dayOf(e);
          return d >= startISO && d <= endISO;
        })
      : [];
  const guides = guidesR.status === "fulfilled" ? guidesR.value : [];
  const availRows = availR.status === "fulfilled" ? availR.value : [];

  const avail: AvailMap = new Map();
  for (const r of availRows) {
    const day = String(r.date).slice(0, 10);
    if (!avail.has(day)) avail.set(day, new Map());
    avail.get(day)!.set(r.guide_id, { shift: r.shift, status: r.status });
  }
  const agenda: Agenda = { events, guides, avail };

  // Disponibilidad ya calculada en código (el modelo no debe restar a mano).
  const nameOf = new Map(guides.map((g) => [g.id, g.name]));
  const disponibilidad: Record<
    string,
    { AM: string[]; PM: string[]; bloqueados: string[] }
  > = {};
  for (const [day, marks] of avail) {
    const entry = {
      AM: [] as string[],
      PM: [] as string[],
      bloqueados: [] as string[],
    };
    for (const g of guides) {
      const mark = marks.get(g.id);
      if (!mark) continue;
      if (mark.status === "blocked") {
        entry.bloqueados.push(g.name);
        continue;
      }
      for (const p of ["AM", "PM"] as const) {
        if (
          marksAvailableFor(mark, p) &&
          !busyGuideIds(events, day, p).has(g.id)
        ) {
          entry[p].push(g.name);
        }
      }
    }
    disponibilidad[day] = entry;
  }

  // Guías agrupados por idioma (también calculado en código).
  const guiasPorIdioma: Record<string, string[]> = {};
  for (const g of guides) {
    for (const l of g.languages) (guiasPorIdioma[l] ??= []).push(g.name);
  }

  const simplified = events.map((e) => ({
    id: e.id,
    tour: e.tour,
    fecha: dayOf(e),
    hora: e.meta?.noTime ? null : e.time,
    periodo: e.meta?.period ?? "NT",
    ciudad: e.meta?.city,
    pax: e.meta?.pax,
    punto_encuentro: e.meta?.meetingPoint,
    estado: e.meta?.status,
    proveedor: e.meta?.providerName ?? null,
    operador: e.meta?.operatorName ?? null,
    guia_correo: e.meta?.tourLeaderName ?? null,
    guia_lead: e.meta?.guideLead?.name ?? null,
    backup_1: e.meta?.backup1?.name ?? null,
    backup_2: e.meta?.backup2?.name ?? null,
    backup_3: e.meta?.backup3?.name ?? null,
    notas: e.meta?.notes,
  }));

  // Sin tarifas cargadas todo saldría a 0 €: en ese caso se avisa en vez de dar ceros.
  const ratesOk = ratesR.status === "fulfilled";
  const facturacion = [
    billCurR.status === "fulfilled" && ratesOk
      ? summarizeBilling(curMonth, billCurR.value, nameOf)
      : { mes: curMonth, error: "no disponible" },
    billPrevR.status === "fulfilled" && ratesOk
      ? summarizeBilling(prevMonth, billPrevR.value, nameOf)
      : { mes: prevMonth, error: "no disponible" },
  ];

  // Extras (todo con la sesión de la coordinadora): tickets, confirmaciones
  // pendientes, vacaciones y comentarios de las guías.
  let extras: Awaited<ReturnType<typeof fetchAssistantExtras>> | null = null;
  try {
    extras = await fetchAssistantExtras(
      startISO,
      endISO,
      events.map((e) => e.id),
      new Map(events.map((e) => [e.id, { fecha: dayOf(e), tour: e.tour }])),
      nameOf,
    );
  } catch {
    extras = null;
  }
  const toursSinGuia = events.filter(isTourWithoutGuide).map((e) => ({
    id: e.id,
    tour: e.tour,
    fecha: dayOf(e),
    periodo: e.meta?.period ?? "NT",
  }));

  const payload: Record<string, unknown> = {
    tours: simplified,
    tours_sin_guia: toursSinGuia,
    ...(extras ?? {}),
    // Solo id, nombre e idiomas: correos y teléfonos NO se envían al modelo.
    guias: guides.map((g) => ({
      id: g.id,
      nombre: g.name,
      idiomas: g.languages,
      registrado: g.hasAccount,
    })),
    guias_por_idioma: guiasPorIdioma,
    disponibilidad,
    facturacion,
  };
  if (toursR.status === "rejected")
    payload.error = "No se pudieron cargar los tours.";

  return { json: JSON.stringify(payload), agenda };
}
