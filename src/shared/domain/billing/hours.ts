import { normalize } from "./cities";

// ─── HORAS Y TIPO DE TOUR ─────────────────────────────────────────────────────

// "8h", "8 H", "8hrs", "8horas", "10 Horas" → 8 / 10. Sin \b al final para que
// "1h30" también cuente (el (?![a-z]) solo evita "8 hotel").
const HOURS_RE = /(\d{1,2})\s*(?:horas?|hrs?|hs|h)(?![a-z])/i;
const HOURS_RE_G = new RegExp(HOURS_RE.source, "gi");

export const parseHours = (s: string): number | null => {
  const m = s.match(HOURS_RE);
  return m ? Number(m[1]) : null;
};

// Palabras que describen la franja y no el tipo de tour. Da igual cómo estén
// escritas: "Full Day", "FullDay", "full-day", "Día completo", "Medio día"...
const PERIOD_SRC = "full[\\s_-]*day|d[ií]a[\\s_-]*completo|medio[\\s_-]*d[ií]a";
const PERIOD_WORDS_RE = new RegExp(PERIOD_SRC, "gi");
const HAS_PERIOD_WORD_RE = new RegExp(PERIOD_SRC, "i");

// Texto de un tipo sin horas ni palabras de franja, normalizado (sin espacios,
// tildes, mayúsculas ni símbolos).
const stripType = (s: string) =>
  normalize(s.replace(HOURS_RE_G, " ").replace(PERIOD_WORDS_RE, " "));

// Tarifa "8h" ↔ tour "Visita Gante - 8 horas". Si la tarifa trae horas, tienen
// que coincidir (salvo ignoreHours); el resto del texto (sin horas ni palabras de
// franja), si lo hay, tiene que estar contenido en el tipo del tour.
export function typeMatches(
  rateType: string,
  tourType: string,
  ignoreHours = false,
): boolean {
  const rh = parseHours(rateType);
  if (!ignoreHours && rh !== null && rh !== parseHours(tourType)) return false;

  const r = stripType(rateType);
  if (r === "") {
    // Solo horas ("8 horas", "Full Day 10 horas"): ya coinciden. Si el tipo de
    // la tarifa era solo "Full Day" sin horas, el tour tiene que decir algo de
    // franja (Full Day / Día completo / Medio día) o repetir el mismo texto.
    return (
      rh !== null ||
      HAS_PERIOD_WORD_RE.test(tourType) ||
      normalize(tourType).includes(normalize(rateType))
    );
  }
  return stripType(tourType).includes(r);
}

// ─── HORAS DESDE EL TEXTO LIBRE (observaciones / visita) ──────────────────────
// Última capa: el Tipo no dice 8h ni 10h pero las observaciones sí ("Duración:
// 10 horas", "10 hrs servicio guia local"). Es texto libre, así que es más
// estricto que HOURS_RE: no cuenta "13:30 h" (hora del día) ni "13h30", y el
// resultado solo se usa si coincide con unas horas que EXISTEN en las tarifas.
const NOTE_HOURS_RE = /(?<![\d:.,])(\d{1,2})\s*(?:horas?|hrs?)(?![a-z])/gi;

/**
 * Horas del texto → horas de tarifa, para los casos que no coinciden tal cual
 * (p. ej. "9 horas de servicio" se cobra como la de 10: { 9: 10 }). Vacío a
 * propósito: no se adivina nada hasta que la admin diga qué corresponde.
 */
export const HOURS_ALIASES: Record<number, number> = {};

export function hoursFromText(text: string | null | undefined): Set<number> {
  const out = new Set<number>();
  if (!text) return out;
  for (const m of text.matchAll(NOTE_HOURS_RE)) {
    const h = Number(m[1]);
    out.add(HOURS_ALIASES[h] ?? h);
  }
  return out;
}
