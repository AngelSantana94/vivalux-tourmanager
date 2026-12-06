// Normaliza el nombre de un idioma al español, para que "Holandés", "Neerlandés",
// "Dutch" o "Nederlands" cuenten como UN solo idioma (filtros del selector de guías).
//
// Es una tabla a mano: para añadir un idioma o una variante, añade una línea.
//   · label   = cómo se muestra (en español)
//   · aliases = otras formas en que puede venir escrito (se comparan sin tildes ni
//               mayúsculas). Dialectos y variantes van aquí.
// Lo que no esté en la tabla se agrupa por su propio nombre (sin tildes ni
// mayúsculas) y se avisa UNA vez por consola ("Idioma sin normalizar"), para saber
// qué línea falta.

const LANGUAGES: { label: string; aliases: string[] }[] = [
  {
    label: "Español",
    aliases: ["espanol", "spanish", "castellano", "castilian", "es", "spa"],
  },
  { label: "Inglés", aliases: ["ingles", "english", "en", "eng"] },
  { label: "Francés", aliases: ["frances", "french", "francais", "fr", "fra"] },
  { label: "Alemán", aliases: ["aleman", "german", "deutsch", "de", "deu"] },
  {
    label: "Neerlandés",
    aliases: [
      "neerlandes",
      "holandes",
      "dutch",
      "nederlands",
      "flamenco",
      "flemish",
      "vlaams",
      "nl",
      "nld",
    ],
  },
  { label: "Italiano", aliases: ["italian", "italiano", "it", "ita"] },
  {
    label: "Portugués",
    aliases: [
      "portugues",
      "portuguese",
      "portugues brasileno",
      "brasileno",
      "brazilian portuguese",
      "pt",
      "por",
    ],
  },
  { label: "Catalán", aliases: ["catalan", "catala", "ca"] },
  { label: "Euskera", aliases: ["vasco", "basque", "euskara", "eu"] },
  { label: "Gallego", aliases: ["galician", "galego", "gl"] },
  { label: "Ruso", aliases: ["russian", "russkiy", "ru"] },
  {
    label: "Chino",
    aliases: ["chinese", "mandarin", "mandarin chino", "zh", "中文"],
  },
  { label: "Japonés", aliases: ["japones", "japanese", "ja", "日本語"] },
  { label: "Coreano", aliases: ["korean", "ko", "한국어"] },
  { label: "Árabe", aliases: ["arabe", "arabic", "ar"] },
  { label: "Hebreo", aliases: ["hebrew", "he"] },
  { label: "Turco", aliases: ["turkish", "tr"] },
  { label: "Griego", aliases: ["greek", "el"] },
  { label: "Polaco", aliases: ["polish", "pl"] },
  { label: "Checo", aliases: ["czech", "cs"] },
  { label: "Eslovaco", aliases: ["slovak", "sk"] },
  { label: "Esloveno", aliases: ["slovene", "slovenian", "sl"] },
  { label: "Croata", aliases: ["croatian", "hr"] },
  { label: "Serbio", aliases: ["serbian", "sr"] },
  { label: "Húngaro", aliases: ["hungaro", "hungarian", "hu"] },
  { label: "Rumano", aliases: ["romanian", "ro"] },
  { label: "Búlgaro", aliases: ["bulgaro", "bulgarian", "bg"] },
  { label: "Ucraniano", aliases: ["ukrainian", "uk"] },
  { label: "Sueco", aliases: ["swedish", "sv"] },
  { label: "Noruego", aliases: ["norwegian", "no"] },
  { label: "Danés", aliases: ["danes", "danish", "da"] },
  { label: "Finés", aliases: ["fines", "finlandes", "finnish", "fi"] },
  { label: "Hindi", aliases: ["hindi", "hi"] },
];

export const normLang = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const BY_ALIAS = new Map<string, { key: string; label: string }>();
for (const l of LANGUAGES) {
  const entry = { key: normLang(l.label), label: l.label };
  BY_ALIAS.set(entry.key, entry);
  for (const a of l.aliases) BY_ALIAS.set(normLang(a), entry);
}

const warned = new Set<string>();

/** { key, label }: `key` identifica el idioma; `label` es el nombre en español. */
export function canonicalLanguage(raw: string): { key: string; label: string } {
  const k = normLang(raw);
  const hit = BY_ALIAS.get(k);
  if (hit) return hit;

  if (k && !warned.has(k)) {
    warned.add(k);
    console.warn(
      `Idioma sin normalizar: "${raw}". Añádelo a LanguageNames.ts para agruparlo.`,
    );
  }
  const trimmed = raw.trim();
  return { key: k, label: trimmed.charAt(0).toUpperCase() + trimmed.slice(1) };
}
