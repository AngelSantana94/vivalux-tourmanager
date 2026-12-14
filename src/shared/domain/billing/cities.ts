import type { BillingTour } from "./types";

// Minúsculas, sin tildes ni símbolos: "A&G" → "ag", "Destino 1" → "destino1".
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const CITY_ALIASES: Record<string, string> = {
  brujas: "brujas",
  brugge: "brujas",
  bruges: "brujas",
  gante: "gante",
  gent: "gante",
  gand: "gante",
  ghent: "gante",
  amberes: "amberes",
  antwerpen: "amberes",
  antwerp: "amberes",
  anvers: "amberes",
  bruselas: "bruselas",
  brussel: "bruselas",
  brussels: "bruselas",
  bruxelles: "bruselas",
  lovaina: "lovaina",
  leuven: "lovaina",
  malinas: "malinas",
  mechelen: "malinas",
  malines: "malinas",
};

/** "Gante - Brujas", "Gante y Brujas" → ["brujas", "gante"] (claves canónicas, ordenadas). */
export function cityKeys(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const parts = raw
    .replace(/\(.*?\)/g, " ") // "(Opcional Malinas -Lovaina)"
    .replace(/\b(am|pm)\b/gi, " ") // "Bruselas AM"
    .split(/\bdesde\b/i)[0] // "Brujas desde Bruselas" → Brujas
    .split(/[+\-/,&]|\s+y\s+/i);

  const set = new Set<string>();
  for (const p of parts) {
    const k = normalize(p).replace(/\d+$/, ""); // "brujas0" → "brujas"
    if (k) set.add(CITY_ALIASES[k] ?? k);
  }
  return [...set].sort();
}

/** "Gent - Brugge", "Gante y Brujas", "Brujas0" → clave canónica ("brujas+gante", "brujas"). */
export const canonCity = (raw: string | null | undefined): string =>
  cityKeys(raw).join("+");

const CITY_LABELS: Record<string, string> = {
  brujas: "Brujas",
  gante: "Gante",
  amberes: "Amberes",
  bruselas: "Bruselas",
  lovaina: "Lovaina",
  malinas: "Malinas",
};

export const cityLabel = (key: string): string =>
  CITY_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);

/**
 * Ciudades entre las que se puede repartir un FULLDAY. [] si no aplica
 * (no es FULLDAY o solo tiene una ciudad).
 */
export function fulldayScopeOptions(
  tour: Pick<BillingTour, "period" | "city">,
): { key: string; label: string }[] {
  if (tour.period !== "FULLDAY") return [];
  const keys = cityKeys(tour.city);
  return keys.length >= 2
    ? keys.map((key) => ({ key, label: cityLabel(key) }))
    : [];
}
