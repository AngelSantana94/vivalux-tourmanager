import type { CalendarEvent } from "../../../shared/domain/tours";

// ─── ORDEN DEL TABLERO ────────────────────────────────────────────────────────
// Prioridad de proveedores. Los nuevos que aparezcan van a la cola
// (entre ellos, por nombre).
const PROVIDER_PRIORITY = ["bespoke", "visolume", "vivalux"];

const normKey = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

function providerRank(name: string | null): number {
  if (!name) return PROVIDER_PRIORITY.length + 1; // sin proveedor: lo último
  const i = PROVIDER_PRIORITY.indexOf(normKey(name));
  return i === -1 ? PROVIDER_PRIORITY.length : i;
}

// Actividad de cada operador = nº de tours no cancelados en todo lo cargado.
export function buildOperatorActivity(
  events: CalendarEvent[],
): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) {
    if (e.meta?.status === "Cancelado") continue;
    const id = e.meta?.operatorId as string | null | undefined;
    if (id) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return m;
}

// Comparador para tours de la MISMA fecha y franja.
// 1) orden manual (board_order) si existe; los que no lo tienen, después
// 2) proveedor: Bespoke > Visolume > Vivalux > resto
// 3) operador con más actividad primero (operadores agrupados)
// 4) hora y id como desempate estable
export function compareBoardTours(
  a: CalendarEvent,
  b: CalendarEvent,
  activity: Map<string, number>,
): number {
  const ao = a.meta?.boardOrder as number | null | undefined;
  const bo = b.meta?.boardOrder as number | null | undefined;
  if (ao != null && bo != null && ao !== bo) return ao - bo;
  if (ao != null && bo == null) return -1;
  if (ao == null && bo != null) return 1;

  const pa = (a.meta?.providerName as string | null) ?? null;
  const pb = (b.meta?.providerName as string | null) ?? null;
  const r = providerRank(pa) - providerRank(pb);
  if (r !== 0) return r;
  // proveedores "resto": agrupados por nombre
  if (providerRank(pa) === PROVIDER_PRIORITY.length) {
    const c = (pa ?? "").localeCompare(pb ?? "");
    if (c !== 0) return c;
  }

  const oa = (a.meta?.operatorId as string | null) ?? null;
  const ob = (b.meta?.operatorId as string | null) ?? null;
  const act = (id: string | null) => (id ? (activity.get(id) ?? 0) : -1);
  if (act(oa) !== act(ob)) return act(ob) - act(oa);

  const na = (a.meta?.operatorName as string | null) ?? "";
  const nb = (b.meta?.operatorName as string | null) ?? "";
  return (
    na.localeCompare(nb) ||
    (oa ?? "").localeCompare(ob ?? "") ||
    a.time.localeCompare(b.time) ||
    a.id.localeCompare(b.id)
  );
}
