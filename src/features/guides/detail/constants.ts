export const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export const DIAS = ["LU", "MA", "MI", "JU", "VI", "SÁ", "DO"];

export const ORANGE_GRADIENT = "linear-gradient(135deg, #ff6b35, #f59e0b)";
export const SURFACE = "bg-base-100 [html[data-theme='light']_&]:bg-white";

// ─── IDIOMAS CON BANDERA ────────────────────────────────────────────────────
// Se reconoce el idioma por nombre (en español o inglés) o por código, sin
// importar mayúsculas ni tildes. Si no está en la lista, solo sale el texto.
export const LANGUAGE_FLAG_CODES: Record<string, string> = {
  espanol: "es",
  castellano: "es",
  spanish: "es",
  es: "es",
  ingles: "gb",
  english: "gb",
  en: "gb",
  frances: "fr",
  french: "fr",
  fr: "fr",
  aleman: "de",
  german: "de",
  de: "de",
  italiano: "it",
  italian: "it",
  it: "it",
  portugues: "pt",
  portuguese: "pt",
  pt: "pt",
  neerlandes: "nl",
  holandes: "nl",
  flamenco: "be",
  dutch: "nl",
  nl: "nl",
  catalan: "es-ct",
  ca: "es-ct",
  ruso: "ru",
  russian: "ru",
  ru: "ru",
  chino: "cn",
  chinese: "cn",
  zh: "cn",
  japones: "jp",
  japanese: "jp",
  ja: "jp",
  arabe: "sa",
  arabic: "sa",
  ar: "sa",
};
