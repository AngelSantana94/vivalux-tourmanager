import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Loader2, MapPin, Search, SearchX, X } from "lucide-react";
import useGuideAvatars from "../../../shared/hooks/useGuideAvatars";
import LanguageFlag, { hasLanguageFlag } from "../../../shared/ui/LanguageFlag";
import { Chip, FilterRow } from "./FilterChips";
import GuideOption from "./GuideOption";
import type { PickerGuide } from "./guidePicker";
import { useGuideFilters } from "./useGuideFilters";

// Selector de guía para un puesto del tour (titular o back-up n).
// Móvil: pantalla completa · escritorio: centrado.
// Filtros: idioma (viene premarcado el idioma del tour) y ciudad del guía.
// Los guías que llegan ya están filtrados por disponibilidad y ocupación.
export default function GuidePickerModal({
  title,
  guides,
  tourLanguage,
  loading = false,
  onPick,
  onClose,
}: {
  /** p. ej. "Añadir guía titular" */
  title: string;
  guides: PickerGuide[];
  /** Idioma del tour: es el filtro de idioma por defecto. */
  tourLanguage: string | null;
  loading?: boolean;
  onPick: (guideId: string) => void;
  onClose: () => void;
}) {
  const avatars = useGuideAvatars(guides.map((g) => g.id));
  const {
    languages,
    cities,
    lang,
    city,
    q,
    setQ,
    setCity,
    chooseLang,
    filtered,
    hasFilters,
    clear,
  } = useGuideFilters(guides, tourLanguage);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[10010] flex md:items-center md:justify-center md:p-6 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-col w-full h-full md:h-[min(720px,90vh)] md:max-w-lg bg-base-100 [html[data-theme='light']_&]:bg-white md:rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* Cabecera */}
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-extrabold truncate">{title}</h3>
            <p className="text-xs opacity-50 mt-0.5">
              {loading
                ? "Calculando disponibilidad…"
                : `${filtered.length} ${filtered.length === 1 ? "guía disponible" : "guías disponibles"}`}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="cursor-pointer w-10 h-10 rounded-full flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-base-content/10 transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* Búsqueda */}
        <div className="px-5 pb-3">
          <label className="flex items-center gap-2 h-10 rounded-xl bg-base-content/5 px-3 focus-within:ring-2 focus-within:ring-primary/40">
            <Search size={15} className="opacity-45 shrink-0" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por nombre"
              className="bg-transparent flex-1 min-w-0 text-sm outline-none"
            />
          </label>
        </div>

        {/* Filtros */}
        <div className="flex flex-col gap-2.5 pb-3 border-b border-base-content/8 max-h-[38vh] overflow-y-auto">
          <FilterRow label="Idioma">
            <Chip active={lang === null} onClick={() => chooseLang(null)}>
              Todos
            </Chip>
            {languages.map((l) => (
              <Chip
                key={l.key}
                active={lang === l.key}
                onClick={() => chooseLang(lang === l.key ? null : l.key)}
              >
                {hasLanguageFlag(l.flag) && (
                  <span className="w-[18px] h-[18px] rounded-full overflow-hidden shrink-0 flex border border-black/10">
                    <LanguageFlag
                      language={l.flag}
                      className="w-full h-full"
                      cover
                      max={1}
                    />
                  </span>
                )}
                {l.label}
              </Chip>
            ))}
          </FilterRow>

          {cities.length > 0 && (
            <FilterRow label="Ciudad">
              <Chip active={city === null} onClick={() => setCity(null)}>
                Todas
              </Chip>
              {cities.map((c) => (
                <Chip
                  key={c.key}
                  active={city === c.key}
                  onClick={() => setCity(city === c.key ? null : c.key)}
                >
                  <MapPin size={12} className="opacity-60" />
                  {c.label}
                </Chip>
              ))}
            </FilterRow>
          )}
        </div>

        {/* Lista */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-2.5">
          {loading && guides.length === 0 ? (
            <div className="flex justify-center py-10">
              <Loader2 className="animate-spin opacity-50" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="w-12 h-12 rounded-full bg-base-content/5 flex items-center justify-center opacity-60">
                <SearchX size={22} />
              </span>
              <p className="text-sm opacity-60 max-w-[16rem]">
                {guides.length === 0
                  ? "No hay guías disponibles para este tour."
                  : "Ningún guía disponible con estos filtros."}
              </p>
              {hasFilters && guides.length > 0 && (
                <button
                  onClick={clear}
                  className="cursor-pointer btn btn-sm btn-outline rounded-xl"
                >
                  Quitar filtros
                </button>
              )}
            </div>
          ) : (
            filtered.map((g) => (
              <GuideOption
                key={g.id}
                guide={g}
                photo={avatars[g.id] ?? null}
                onClick={() => onPick(g.id)}
              />
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
