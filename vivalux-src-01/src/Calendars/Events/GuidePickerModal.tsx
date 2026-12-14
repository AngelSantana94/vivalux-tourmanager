import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, MapPin, Search, SearchX, X } from "lucide-react";
import LanguageFlag, { hasLanguageFlag } from "./LanguageFlag";
// Ajusta la ruta si UseGuideAvatar vive en otra carpeta.
import useGuideAvatars from "../UseGuideAvatar";
import { canonicalLanguage } from "./LanguageNames";

// Selector de guía para un puesto del tour (titular o back-up n).
// Móvil: pantalla completa · escritorio: centrado.
// Filtros: idioma (viene premarcado el idioma del tour) y ciudad del guía.
// Los guías que llegan ya están filtrados por disponibilidad y ocupación.

export interface PickerGuide {
  id: string;
  name: string;
  email: string | null;
  city?: string | null;
  languages?: string[] | null;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
            <Chip
              active={lang === null}
              onClick={() => {
                setLangTouched(true);
                setLang(null);
              }}
            >
              Todos
            </Chip>
            {languages.map((l) => (
              <Chip
                key={l.key}
                active={lang === l.key}
                onClick={() => {
                  setLangTouched(true);
                  setLang(lang === l.key ? null : l.key);
                }}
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

// ─── PIEZAS ─────────────────────────────────────────────────────────────────
function FilterRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="px-5 text-[10px] font-bold uppercase tracking-[0.08em] opacity-40">
        {label}
      </span>
      <div className="flex flex-wrap gap-2 px-5">
        {children}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "cursor-pointer flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] font-semibold border transition",
        active
          ? "bg-base-content text-base-100 border-base-content"
          : "border-base-content/15 hover:bg-base-content/5",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function GuideOption({
  guide,
  photo,
  onClick,
}: {
  guide: PickerGuide;
  photo: string | null;
  onClick: () => void;
}) {
  const [broken, setBroken] = useState(false);
  // Idiomas normalizados y sin repetir ("Holandés" + "Neerlandés" = uno).
  const langs = (() => {
    const seen = new Map<string, { label: string; flag: string }>();
    for (const raw of guide.languages ?? []) {
      const c = canonicalLanguage(raw);
      if (c.key && !seen.has(c.key))
        seen.set(c.key, {
          label: c.label,
          flag: hasLanguageFlag(raw) ? raw : c.label,
        });
    }
    return [...seen.values()];
  })();

  return (
    <button
      onClick={onClick}
      className="cursor-pointer w-full text-left flex items-start gap-3 rounded-2xl border border-base-content/10 p-3 hover:border-primary/40 hover:shadow-md active:scale-[0.99] transition"
    >
      <span className="w-11 h-11 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-indigo-50 text-indigo-600 text-base font-bold ring-1 ring-black/5">
        {photo && !broken ? (
          <img
            src={photo}
            alt=""
            className="w-full h-full object-cover"
            onError={() => setBroken(true)}
          />
        ) : (
          guide.name.trim().charAt(0).toUpperCase()
        )}
      </span>

      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-sm font-bold truncate">{guide.name}</span>
        <span className="text-xs opacity-55 truncate">
          {guide.email || "Sin email"}
        </span>

        {(langs.length > 0 || guide.city) && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
            {langs.length > 0 && (
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="flex -space-x-1">
                  {langs.slice(0, 4).map(
                    (l) =>
                      hasLanguageFlag(l.flag) && (
                        <span
                          key={l.label}
                          className="w-4 h-4 rounded-full overflow-hidden flex border border-base-100 ring-1 ring-black/10"
                        >
                          <LanguageFlag
                            language={l.flag}
                            className="w-full h-full"
                            cover
                            max={1}
                          />
                        </span>
                      ),
                  )}
                </span>
                <span className="text-[11px] font-medium opacity-65 truncate">
                  {langs.map((l) => l.label).join(" · ")}
                </span>
              </span>
            )}
            {guide.city && (
              <span className="flex items-center gap-1 text-[11px] font-medium opacity-55 shrink-0">
                <MapPin size={11} />
                {guide.city}
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}