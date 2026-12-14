import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchVisibleGuides,
  isTourWithoutGuide,
  normalizePeriod,
  type CalendarEvent,
  type GuideRef,
} from "../../../../shared/domain/tours";
import { PERIOD_ORDER, SLOTS, SLOT_META } from "./constants";
import { metaOf, norm, statusOf } from "./helpers";
import type { Ctx, Option, SheetStats } from "./types";

// ─── DATOS DE LA HOJA ───────────────────────────────────────────────────────
// De los tours que llegan (ya filtrados por el tablero) saca los del mes, les
// aplica los filtros propios de la hoja y los deja en una lista plana ordenada.
export function useMonthRows(
  events: CalendarEvent[],
  allEvents: CalendarEvent[],
  monthKey: string,
) {
  // ── Filtros propios de la hoja ──
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [onlyNoGuide, setOnlyNoGuide] = useState(false);

  // ── Guías (para nombres en el selector y rechazos) ──
  const [guidesById, setGuidesById] = useState<Map<string, GuideRef>>(
    new Map(),
  );
  useEffect(() => {
    let alive = true;
    fetchVisibleGuides()
      .then((m) => {
        if (alive) setGuidesById(m);
      })
      .catch(() => {
        /* sin lista: el selector mostrará vacío, la hoja sigue funcionando */
      });
    return () => {
      alive = false;
    };
  }, []);

  // ── Opciones de los desplegables (de todos los tours, sin filtrar) ──
  const ctx: Ctx = useMemo(() => {
    const collect = (
      idKey: "providerId" | "operatorId" | "tourLeaderId",
      nameKey: "providerName" | "operatorName" | "tourLeaderName",
    ): Option[] => {
      const map = new Map<string, string>();
      for (const e of allEvents) {
        const m = metaOf(e);
        const id = m[idKey];
        const name = m[nameKey];
        if (id && name) map.set(id, name);
      }
      return [...map.entries()]
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label));
    };
    return {
      providers: collect("providerId", "providerName"),
      operators: collect("operatorId", "operatorName"),
      leaders: collect("tourLeaderId", "tourLeaderName"),
      guidesById,
    };
  }, [allEvents, guidesById]);

  // ── Datos del mes ──
  const monthEvents = useMemo(
    () => events.filter((e) => e.date.startsWith(monthKey)),
    [events, monthKey],
  );

  const stats: SheetStats = useMemo(() => {
    const byStatus: Record<string, number> = {};
    let pax = 0;
    let noGuide = 0;
    for (const e of monthEvents) {
      const s = statusOf(e);
      byStatus[s] = (byStatus[s] ?? 0) + 1;
      if (s !== "Cancelado") {
        pax += Number(metaOf(e).pax ?? 0);
      }
      // Misma regla que el triángulo del tablero y el aviso de 72 h.
      if (isTourWithoutGuide(e)) noGuide++;
    }
    return { byStatus, pax, noGuide };
  }, [monthEvents]);

  const visible = useMemo(() => {
    const q = norm(search.trim());
    return monthEvents.filter((e) => {
      const s = statusOf(e);
      if (statusFilter && s !== statusFilter) return false;
      if (onlyNoGuide && !isTourWithoutGuide(e)) return false;
      if (!q) return true;
      const m = metaOf(e);
      const hay = [
        e.tour,
        m.serviceId,
        m.operatorName,
        m.providerName,
        m.tourLeaderName,
        m.city,
        m.notes,
        m.meetingPoint,
        m.visitaOTour,
        m.almuerzo,
        m.cena,
        m.transporte,
        m.contactoTransporte,
        ...SLOTS.map((sl) => m[SLOT_META[sl]]?.name),
      ]
        .filter(Boolean)
        .join(" ");
      return norm(hay).includes(q);
    });
  }, [monthEvents, search, statusFilter, onlyNoGuide]);

  // Lista plana, ordenada por fecha → franja → hora → nombre.
  const rows = useMemo(
    () =>
      [...visible].sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (PERIOD_ORDER[normalizePeriod(metaOf(a).period)] ?? 9) -
            (PERIOD_ORDER[normalizePeriod(metaOf(b).period)] ?? 9) ||
          a.time.localeCompare(b.time) ||
          a.tour.localeCompare(b.tour),
      ),
    [visible],
  );
  const rowIndex = useMemo(
    () => new Map(rows.map((e, i) => [e.id, i])),
    [rows],
  );
  // Primera fila de cada día: lleva la línea de separación y el ancla de "hoy".
  const firstOfDay = useMemo(() => {
    const s = new Set<string>();
    let prev = "";
    for (const e of rows) {
      if (e.date !== prev) s.add(e.id);
      prev = e.date;
    }
    return s;
  }, [rows]);

  const findEvent = useCallback(
    (id: string) =>
      rows.find((r) => r.id === id) ?? allEvents.find((r) => r.id === id),
    [rows, allEvents],
  );

  return {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    onlyNoGuide,
    setOnlyNoGuide,
    guidesById,
    ctx,
    monthEvents,
    stats,
    rows,
    rowIndex,
    firstOfDay,
    findEvent,
  };
}
