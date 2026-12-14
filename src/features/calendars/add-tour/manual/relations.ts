// Relaciones proveedor → operador → guía correo / tipo de tour, deducidas de
// los tours que ya existen (no hay tablas de relación).
import type { RefItem, TourLink } from "../../services/quickCreate.types";
import { norm } from "./helpers";

export function indexPairs(
  links: TourLink[],
  parent: "provider_id" | "tour_operator_id",
  child: "tour_operator_id" | "tour_leader_id",
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();

  for (const link of links) {
    const p = link[parent];
    const c = link[child];
    if (!p || !c) continue;

    const set = out.get(p) ?? new Set<string>();
    set.add(c);
    out.set(p, set);
  }

  return out;
}

// owner (proveedor u operador) → tipo normalizado → ortografía → nº de usos
type TypeIndex = Map<string, Map<string, Map<string, number>>>;

export function indexTourTypes(
  links: TourLink[],
  owner: "provider_id" | "tour_operator_id",
): TypeIndex {
  const out: TypeIndex = new Map();

  for (const link of links) {
    const ownerId = link[owner];
    const type = link.tour_type?.trim();
    if (!ownerId || !type) continue;

    const byType = out.get(ownerId) ?? new Map();
    const key = norm(type);
    const spellings = byType.get(key) ?? new Map<string, number>();
    spellings.set(type, (spellings.get(type) ?? 0) + 1);
    byType.set(key, spellings);
    out.set(ownerId, byType);
  }

  return out;
}

// Un único elemento por tipo (aunque esté escrito distinto), con la ortografía
// más usada. Se usa el propio texto como id: los tipos no tienen tabla.
export function tourTypeItems(index: TypeIndex, ownerId: string): RefItem[] {
  const byType = index.get(ownerId);
  if (!byType) return [];

  const items: RefItem[] = [];

  for (const [key, spellings] of byType) {
    let best = "";
    let bestCount = -1;
    for (const [spelling, count] of spellings) {
      if (count > bestCount) {
        best = spelling;
        bestCount = count;
      }
    }
    items.push({ id: key, name: best });
  }

  return items.sort((a, b) => a.name.localeCompare(b.name));
}
