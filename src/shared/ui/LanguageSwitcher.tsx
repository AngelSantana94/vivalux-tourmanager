import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGUAGES } from "../../i18n";

// Píldora minimalista: ES · EN · NL. Funciona igual en móvil y escritorio
// (no depende del header). El idioma elegido lo guarda i18next en
// localStorage ("lang"), así que sobrevive al login y a recargar la página.
export default function LanguageSwitcher({
  className = "",
}: {
  className?: string;
}) {
  const { t, i18n } = useTranslation("common");
  // No usamos resolvedLanguage: si un idioma aún no tiene traducciones,
  // resolvedLanguage seguiría marcando español y el botón parecería roto.
  const current = (i18n.language || "es").slice(0, 2);

  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className={`inline-flex items-center rounded-full border border-gray-200 bg-white p-0.5 ${className}`}
    >
      {SUPPORTED_LANGUAGES.map(({ code, label }) => {
        const active = current === code;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={() => void i18n.changeLanguage(code)}
            className={[
              "px-2 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider leading-none transition-colors",
              active
                ? "bg-[var(--primary)] text-white"
                : "text-gray-400 hover:text-gray-700",
            ].join(" ")}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}
