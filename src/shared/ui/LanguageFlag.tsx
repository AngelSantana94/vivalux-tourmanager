// Librería de banderas (SVG como componentes React, solo se empaquetan las que
// se importan): npm i country-flag-icons
import type { ReactNode } from "react";
import { DE, ES, FR, GB, IT, NL, PT } from "country-flag-icons/react/3x2";
import type { FlagComponent } from "country-flag-icons/react/3x2";

// Idiomas que se pueden elegir al editar un tour (mismos nombres canónicos que
// guarda la edge en `tours.language` y que usan los guías).
export const LANGUAGE_OPTIONS = [
  "Español",
  "Inglés",
  "Francés",
  "Neerlandés",
  "Alemán",
  "Italiano",
  "Portugués",
];

const norm = (v: string) =>
  v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Idioma (normalizado, sin acentos) -> bandera. Un idioma no es un país: se usa
// la bandera "de referencia" (inglés = Reino Unido, portugués = Portugal…).
// Para añadir uno: importa su bandera arriba y añade aquí sus nombres.
const FLAG_BY_LANGUAGE: Record<string, FlagComponent> = {
  espanol: ES,
  castellano: ES,
  spanish: ES,
  es: ES,
  ingles: GB,
  english: GB,
  en: GB,
  frances: FR,
  french: FR,
  fr: FR,
  neerlandes: NL,
  holandes: NL,
  dutch: NL,
  nl: NL,
  aleman: DE,
  german: DE,
  de: DE,
  italiano: IT,
  italian: IT,
  it: IT,
  portugues: PT,
  portuguese: PT,
  pt: PT,
};

// "Español/Inglés", "Español, Inglés", "Español y Inglés" -> varias banderas.
function flagsFor(language: string): { name: string; Flag: FlagComponent }[] {
  const seen = new Set<FlagComponent>();
  const out: { name: string; Flag: FlagComponent }[] = [];
  for (const part of language.split(/[\/,;+&]|\sy\s/i)) {
    const name = part.trim();
    const Flag = FLAG_BY_LANGUAGE[norm(name)];
    if (Flag && !seen.has(Flag)) {
      seen.add(Flag);
      out.push({ name, Flag });
    }
  }
  return out;
}

// ¿Hay alguna bandera para este idioma? Sirve para no reservar sitio si no la hay.
export function hasLanguageFlag(language: string | null | undefined): boolean {
  return !!language && flagsFor(language).length > 0;
}

/**
 * Bandera(s) del idioma de un tour. Sin idioma o con uno no reconocido pinta
 * `fallback` (por defecto nada: sin dato, sin bandera).
 *  · cover: rellena el contenedor recortando (para círculos / cuadrados).
 *  · max: nº máximo de banderas (p. ej. 1 si el idioma es "Español/Inglés").
 */
export default function LanguageFlag({
  language,
  className = "h-4 w-6 rounded-[3px] shadow-sm shrink-0",
  cover = false,
  max,
  fallback = null,
}: {
  language: string | null | undefined;
  className?: string;
  cover?: boolean;
  max?: number;
  fallback?: ReactNode;
}) {
  const flags = language ? flagsFor(language).slice(0, max) : [];
  if (flags.length === 0) return <>{fallback}</>;

  return (
    <span
      className={`inline-flex items-center gap-1 ${
        cover ? "w-full h-full" : "shrink-0"
      }`}
    >
      {flags.map(({ name, Flag }) => (
        <Flag
          key={name}
          title={name}
          className={className}
          {...(cover ? { preserveAspectRatio: "xMidYMid slice" } : {})}
        />
      ))}
    </span>
  );
}
