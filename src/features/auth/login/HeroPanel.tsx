import { useTranslation } from "react-i18next";
import { FEATURES, HERO_IMAGE } from "./constants";

// Fondo del login en móvil (la columna izquierda solo se ve desde lg).
export function MobileBackground() {
  return (
    <div className="absolute inset-0 lg:hidden overflow-hidden">
      <img
        src={HERO_IMAGE}
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
      />

      <div className="absolute inset-0 bg-gradient-to-br from-[#032018]/90 via-[#062e24]/75 to-[#000]/55" />
    </div>
  );
}

// Columna izquierda de escritorio: titular, texto y características.
export default function HeroPanel() {
  const { t } = useTranslation("login");

  return (
    <div className="hidden lg:flex lg:w-1/2 relative min-h-0 flex-col justify-between px-10 py-6 xl:px-12 xl:py-7 overflow-hidden text-white">
      <img
        src={HERO_IMAGE}
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
      />

      <div className="absolute inset-0 bg-gradient-to-tr from-[#032018]/90 via-[#062e24]/75 to-black/30" />

      <div className="relative z-10 my-auto py-4 xl:py-6">
        <h1 className="font-serif text-3xl xl:text-4xl font-light leading-tight mb-3 text-amber-50/95 italic">
          {t("hero.line1")}
          <br />
          {t("hero.line2")}
          <br />
          <span className="font-normal not-italic text-white">
            {t("hero.line3")}
          </span>
        </h1>

        <p className="text-xs xl:text-sm text-white/80 max-w-md font-light leading-relaxed mb-5">
          {t("hero.text")}
        </p>

        <div className="space-y-3 max-w-md border-t border-white/10 pt-4">
          {FEATURES.map((f) => (
            <div key={f.key} className="flex items-start gap-3.5">
              <div className="p-1.5 bg-white/10 rounded-lg text-amber-200">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.5"
                    d={f.path}
                  />
                </svg>
              </div>

              <div>
                <h3 className="text-[11px] font-semibold text-white">
                  {t(`features.${f.key}.title`)}
                </h3>
                <p className="text-[10px] text-white/60">
                  {t(`features.${f.key}.text`)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="relative z-10 text-[10px] text-white/50 italic font-serif">
        {t("hero.motto")}
      </div>
    </div>
  );
}
