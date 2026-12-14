import { BILL_BACKUPS, SLOT_PREFERENCE } from "./constants";
import { getGuideFinance, getTourFinance } from "./finance";
import type {
  BillingTour,
  GuideLine,
  GuideRole,
  MonthBilling,
  SlotOverrides,
  TourBilling,
  TourFinance,
} from "./types";

// ─── MES COMPLETO: UN COBRO POR GUÍA, DÍA Y FRANJA ────────────────────────────
// Cada guía asignado (lead y TODOS los back-ups) cobra la tarifa y suma su
// propia comisión, PERO un guía solo cobra una vez por día y franja (AM/PM/NT/
// FULLDAY). Si tiene varios tours en la misma franja, cobra en UNO solo,
// elegido así:
//   1. Por ROL: lead > back-up 1 > back-up 2 > back-up 3.
//   2. A igual rol, el primero de la lista (ver compareEntries).
//   3. El guía puede cambiar a mano el tour principal de esa franja
//      (SlotOverrides); si el cambio no es válido, se vuelve al automático.

/** Clave de una franja de un guía: "guía|fecha|franja". */
export const slotKeyOf = (guideId: string, date: string, period: string) =>
  `${guideId}|${date}|${period}`;

const PERIOD_ORDER = { AM: 0, PM: 1, NT: 2, FULLDAY: 3 } as const;

interface Entry {
  tour: BillingTour;
  fin: TourFinance;
}

interface Assigned {
  id: string;
  role: GuideRole;
  /** 0 = lead, 1 = back-up 1, 2 = back-up 2... (menor = más prioridad). */
  rank: number;
}

interface Candidate {
  tourId: string;
  roleRank: number;
  /** Posición del tour en la lista ordenada (desempate a igual rol). */
  order: number;
}

// Guías que cobran en un tour: el lead y cada back-up (sin repetir), con su
// posición. Los back-ups ya vienen en orden (backup_1, backup_2, backup_3).
function paidGuides(tour: BillingTour): Assigned[] {
  const out: Assigned[] = [];
  const seen = new Set<string>();

  if (tour.leadId) {
    out.push({ id: tour.leadId, role: "lead", rank: 0 });
    seen.add(tour.leadId);
  }
  if (BILL_BACKUPS) {
    let rank = 1;
    for (const backup of tour.backups) {
      if (seen.has(backup.id)) continue;
      seen.add(backup.id);
      out.push({ id: backup.id, role: "backup", rank: rank++ });
    }
  }
  return out;
}

// Menor = antes. Solo desempata tours de la misma fecha y franja.
function slotRank({ tour, fin }: Entry): number {
  return (
    (fin.rated ? 0 : 4) + // un tour sin tarifa no debe quitarle el cobro a otro
    (tour.completed ? 0 : 2) + // finalizado antes que solo confirmado
    (fin.invoiced ? 1 : 0) // efectivo antes que factura
  );
}

function compareEntries(a: Entry, b: Entry): number {
  if (a.tour.date !== b.tour.date) return a.tour.date < b.tour.date ? -1 : 1;

  const period = PERIOD_ORDER[a.tour.period] - PERIOD_ORDER[b.tour.period];
  if (period !== 0) return period;

  if (SLOT_PREFERENCE) {
    const rank = slotRank(a) - slotRank(b);
    if (rank !== 0) return rank;
  }

  return (a.tour.serviceId ?? a.tour.id).localeCompare(
    b.tour.serviceId ?? b.tour.id,
    "es",
    { numeric: true },
  );
}

// Calcula todo el mes de una vez, porque saber si a un guía le toca cobrar en
// un tour depende de los demás tours de su día. Un guía asignado a varios tours
// el mismo día y en la misma franja cobra UNA sola vez, tanto en efectivo como
// en factura, en el tour que gane así:
//   1. `overrides`: si el guía eligió a mano uno de esos tours, ese.
//   2. Mejor rol (lead > back-up 1 > back-up 2 > ...).
//   3. A igual rol, el primero según compareEntries.
// En los demás aparece como "ya contado" y no suma.
//
// Los importes de cada guía salen de getGuideFinance (alcance / tarifa manual);
// los del tour son la suma de los guías que cuentan en él.
export function buildMonthBilling(
  tours: BillingTour[],
  overrides: SlotOverrides = {},
): MonthBilling {
  const entries: Entry[] = tours.map((tour) => ({
    tour,
    fin: getTourFinance(tour),
  }));
  entries.sort(compareEntries);

  const byId = new Map(entries.map((e) => [e.tour.id, e.tour]));

  // 1) Candidatos por guía, día y franja.
  const assignedByTour = new Map<string, Assigned[]>();
  const candidates = new Map<string, Candidate[]>();

  entries.forEach(({ tour }, order) => {
    const assigned = paidGuides(tour);
    assignedByTour.set(tour.id, assigned);

    for (const g of assigned) {
      const slot = slotKeyOf(g.id, tour.date, tour.period);
      const list = candidates.get(slot);
      const candidate = { tourId: tour.id, roleRank: g.rank, order };
      if (list) list.push(candidate);
      else candidates.set(slot, [candidate]);
    }
  });

  // 2) Ganador de cada franja.
  const winners = new Map<string, { tourId: string; manual: boolean }>();

  for (const [slot, list] of candidates) {
    const auto = list.reduce((best, c) =>
      c.roleRank < best.roleRank ||
        (c.roleRank === best.roleRank && c.order < best.order)
        ? c
        : best
    );

    const forced = overrides[slot];
    const valid = forced !== undefined && list.some((c) => c.tourId === forced);

    winners.set(slot, {
      tourId: valid ? forced : auto.tourId,
      // Si la elección coincide con la automática no cuenta como manual.
      manual: valid && forced !== auto.tourId,
    });
  }

  // 3) Líneas y totales por tour.
  const bills = new Map<string, TourBilling>();
  const lines: GuideLine[] = [];

  for (const { tour, fin } of entries) {
    const assigned = assignedByTour.get(tour.id) ?? [];
    const countedFins: TourFinance[] = [];

    for (const g of assigned) {
      const slot = slotKeyOf(g.id, tour.date, tour.period);
      const winner = winners.get(slot)!;
      const isCounted = winner.tourId === tour.id;

      const gf = getGuideFinance(tour, g.id);
      if (isCounted) countedFins.push(gf.fin);

      const winnerTour = byId.get(winner.tourId);
      lines.push({
        tourId: tour.id,
        guideId: g.id,
        role: g.role,
        roleRank: g.rank,
        fin: gf.fin,
        counted: isCounted,
        countedIn: isCounted
          ? null
          : (winnerTour?.serviceId ?? winnerTour?.id ?? null),
        slot,
        manual: winner.manual,
        scope: gf.scope,
        source: gf.source,
        scopeStale: gf.scopeStale,
        overrideMissing: gf.overrideMissing,
      });
    }

    const counted = countedFins.length;
    // Un tour hecho sin nadie asignado se cuenta una vez, como antes.
    const used = assigned.length === 0 ? [fin] : countedFins;

    const commissions = used
      .map((f) => f.commission)
      .filter((c): c is number => c !== null);

    bills.set(tour.id, {
      perGuide: fin,
      guides: assigned.length === 0 ? 1 : counted,
      skipped: assigned.length - counted,
      total: used.reduce((s, f) => s + f.total, 0),
      guide: used.reduce((s, f) => s + f.guide, 0),
      commission: commissions.length
        ? commissions.reduce((s, c) => s + c, 0)
        : null,
      invoiced: used.length ? used.every((f) => f.invoiced) : fin.invoiced,
      rated: used.length ? used.every((f) => f.rated) : fin.rated,
    });
  }

  const sorted = entries.map((e) => e.tour);
  return {
    tours: sorted,
    tourById: new Map(sorted.map((t) => [t.id, t])),
    bills,
    lines,
  };
}
