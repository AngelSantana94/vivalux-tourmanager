import type { DirectoryItem } from "./Services/Directory.adapter";

// Tipos de elemento que se pueden renombrar y fusionar desde una lista.
export type ListKind = "operator" | "leader";

export const KIND_LABEL: Record<ListKind, string> = {
  operator: "operadores",
  leader: "guías correo",
};

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Error inesperado";
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

// ─── DETECCIÓN DE POSIBLES DUPLICADOS ───────────────────────────────────────
// Solo es una pista visual: la decisión de fusionar siempre es de la
// coordinadora. Dos nombres se marcan como parecidos si, sin tildes,
// mayúsculas ni signos, son iguales, uno empieza por el otro
// ("walkingt" / "walkingtour" / "walkingtours", "franci" / "francini") o
// se diferencian en un par de letras (erratas como "frnaci").

function digits(s: string | null | undefined): string {
  return (s ?? "").replace(/\D/g, "");
}

function tokens(s: string): string[] {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}
function normKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(
        prev[j] + 1,
        prev[j - 1] + 1,
        diag + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diag = tmp;
    }
  }
  return prev[b.length];
}

function looksSimilar(a: DirectoryItem, b: DirectoryItem): boolean {
  // 1) Mismo teléfono (últimos 9 dígitos, ignora prefijo y espacios).
  const pa = digits(a.phone);
  const pb = digits(b.phone);
  if (pa.length >= 8 && pb.length >= 8 && pa.slice(-9) === pb.slice(-9)) {
    return true;
  }

  const x = normKey(a.name);
  const y = normKey(b.name);
  if (!x || !y) return false;
  if (x === y) return true;

  const [short, long] = x.length <= y.length ? [x, y] : [y, x];

  // 2) Uno es el otro con apellido añadido: "Dennis Siges" / "Dennis Siges
  //    Quesada". Solo si el corto tiene 2+ palabras (un "David" suelto no vale).
  const ta = tokens(a.name);
  const tb = tokens(b.name);
  const [ts, tl] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (ts.length >= 2 && ts.every((t) => tl.includes(t))) return true;

  // 3) Uno empieza por el otro ("walkingt" / "walkingtours"), pero solo si
  //    el corto tiene peso: 6+ letras y al menos el 60 % del largo.
  if (
    short.length >= 6 &&
    long.startsWith(short) &&
    short.length / long.length >= 0.6
  ) {
    return true;
  }

  // 4) Errata: 1 letra de diferencia (6+ letras) o 2 (12+ letras).
  const maxDist = short.length >= 12 ? 2 : short.length >= 6 ? 1 : 0;
  return maxDist > 0 && editDistance(x, y) <= maxDist;
}

export function findSimilarIds(
  items: DirectoryItem[],
  dismissed: Set<string>,
): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (dismissed.has(pairKey(items[i].id, items[j].id))) continue;
      if (looksSimilar(items[i], items[j])) {
        ids.add(items[i].id);
        ids.add(items[j].id);
      }
    }
  }
  return ids;
}