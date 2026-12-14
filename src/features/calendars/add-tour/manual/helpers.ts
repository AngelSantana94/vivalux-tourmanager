import { getTodayStr } from "../../../../shared/utils/date";
import type { SheetChoice } from "../../services/quickCreate.types";
import {
  CLUB60_RE,
  DEFAULT_CITY,
  DEFAULT_LANGUAGE,
  DEFAULT_MEETING_POINT,
  GENERATED_ID_PREFIX,
  SHEET_OPTIONS,
  SHEET_SYNC_BY_PROVIDER,
} from "./constants";
import type { FormState } from "./types";

// Normaliza para comparar nombres: sin tildes, sin mayúsculas, sin espacios
// sobrantes. Misma idea que `norm` en las edge functions, así la webapp y la
// importación reconocen los mismos nombres y no se duplican operadores/guías.
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function slug(value: string, maxLength: number) {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, maxLength)
      .toUpperCase() || "X"
  );
}

export const sheetDefaults = (sheet: SheetChoice) =>
  SHEET_OPTIONS.find((o) => o.value === sheet) ?? SHEET_OPTIONS[0];

// Solo Bespoke tiene dos agendas y por eso pregunta cuál.
export const isBespoke = (providerName: string) =>
  /bespoke/.test(norm(providerName));

export function generateServiceId(
  date: string,
  operator: string,
  leader: string,
) {
  return `${GENERATED_ID_PREFIX}${date.replace(/-/g, "")}-${slug(
    operator,
    8,
  )}-${slug(leader, 14)}`;
}

export const isClub60 = (tourType: string) => CLUB60_RE.test(norm(tourType));

export function club60Ids(date: string): string[] {
  const ymd = date.replace(/-/g, "");
  return [1, 2].map((n) => `C60-${ymd}#${n}`);
}

export function syncFunctionFor(providerName: string): string | null {
  const n = norm(providerName);
  if (!n) return null;
  return SHEET_SYNC_BY_PROVIDER.find((r) => r.match.test(n))?.fn ?? null;
}

export function emptyForm(): FormState {
  return {
    service_id: "",
    tour_type: "",
    date: getTodayStr(),
    pax: 0,
    period: "NT",

    tour_leader_id: null,
    tour_leader_name: "",
    tour_leader_phone: "",

    provider_id: null,
    provider_name: "",

    tour_operator_id: null,
    tour_operator_name: "",

    city: DEFAULT_CITY,
    meeting_point: DEFAULT_MEETING_POINT,

    language: DEFAULT_LANGUAGE,
    sheet: "brujas",
    visita_o_tour: "",
    almuerzo: "",
    cena: "",
    transporte: "",
    contacto_transporte: "",

    status: "Pendiente",
  };
}
