// Opciones de idioma y ciudad, y lista filtrada del selector de guía.
import { useEffect, useMemo, useState } from "react";
import { canonicalLanguage } from "../../../shared/utils/languageNames";
import { hasLanguageFlag } from "../../../shared/ui/LanguageFlag";
import { norm, type PickerGuide } from "./guidePicker";

export function useGuideFilters(
  guides: PickerGuide[],
  tourLanguage: string | null,
) {
  // Idiomas y ciudades que existen entre los guías disponibles.
  // Idiomas ya normalizados al español: "Holandés" y "Neerlandés" son uno solo.
  // `flag` = el nombre (tal como viene en los perfiles) que LanguageFlag reconoce.
  const languages = useMemo(() => {
    const count = new Map<string, { label: string; flag: string; n: number }>();
    for (const g of guides) {
      const seen = new Set<string>();
      for (const raw of g.languages ?? []) {
        const c = canonicalLanguage(raw);
        if (!c.key || seen.has(c.key)) continue;
        seen.add(c.key);
        const cur = count.get(c.key);
        count.set(c.key, {
          label: c.label,
          flag:
            cur?.flag && hasLanguageFlag(cur.flag)
              ? cur.flag
              : hasLanguageFlag(raw)
                ? raw
                : (cur?.flag ?? c.label),
          n: (cur?.n ?? 0) + 1,
        });
      }
    }
    return [...count.entries()]
      .sort((a, b) => b[1].n - a[1].n || a[1].label.localeCompare(b[1].label))
      .map(([key, v]) => ({ key, label: v.label, flag: v.flag, n: v.n }));
  }, [guides]);

  const cities = useMemo(() => {
    const count = new Map<string, { label: string; n: number }>();
    for (const g of guides) {
      const c = g.city?.trim();
      if (!c) continue;
      const k = norm(c);
      const cur = count.get(k);
      count.set(k, { label: cur?.label ?? c, n: (cur?.n ?? 0) + 1 });
    }
    return [...count.entries()]
      .sort((a, b) => a[1].label.localeCompare(b[1].label))
      .map(([key, v]) => ({ key, label: v.label, n: v.n }));
  }, [guides]);

  // Idioma premarcado = el del tour (si algún guía lo habla).
  const defaultLang = useMemo(() => {
    const k = tourLanguage ? canonicalLanguage(tourLanguage).key : "";
    return languages.some((l) => l.key === k) ? k : null;
  }, [languages, tourLanguage]);

  const [lang, setLang] = useState<string | null>(defaultLang);
  const [city, setCity] = useState<string | null>(null);
  const [q, setQ] = useState("");

  // Si los guías llegan después de abrir (disponibilidad cargando), se aplica
  // el idioma por defecto una sola vez.
  const [langTouched, setLangTouched] = useState(false);
  useEffect(() => {
    if (!langTouched) setLang(defaultLang);
  }, [defaultLang, langTouched]);

  const filtered = useMemo(
    () =>
      guides.filter((g) => {
        if (
          lang &&
          !(g.languages ?? []).some((l) => canonicalLanguage(l).key === lang)
        )
          return false;
        if (city && norm(g.city ?? "") !== city) return false;
        if (q && !norm(g.name).includes(norm(q))) return false;
        return true;
      }),
    [guides, lang, city, q],
  );

  const hasFilters = !!lang || !!city || !!q;
  const clear = () => {
    setLangTouched(true);
    setLang(null);
    setCity(null);
    setQ("");
  };

  return {
    languages,
    cities,
    lang,
    city,
    q,
    setQ,
    setCity,
    // Elegir idioma a mano desactiva el preseleccionado.
    chooseLang: (value: string | null) => {
      setLangTouched(true);
      setLang(value);
    },
    filtered,
    hasFilters,
    clear,
  };
}
