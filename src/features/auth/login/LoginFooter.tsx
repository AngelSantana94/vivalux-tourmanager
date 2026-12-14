import { useTranslation } from "react-i18next";
import { LEGAL_LINKS, LEGAL_ORDER } from "./constants";

export default function LoginFooter() {
  const { t } = useTranslation("login");
  const { t: tc } = useTranslation("common");

  return (
  <footer className="hidden md:flex relative z-20 bg-[var(--header-bg)] text-white/70 px-5 py-2 lg:px-6 flex-wrap items-center justify-between border-t border-white/10 gap-x-4 gap-y-1 text-[10px]">
    <div className="flex items-center gap-2.5">
      <img
        src="/vivalux-logo.png"
        alt="VivaLux Tour Manager"
        className="max-w-[56px] h-auto"
      />

      <span className="font-serif tracking-widest text-white text-[10px]">
        VIVALUX
      </span>

      <span className="text-white/30">|</span>

      <span className="text-white/60">Tour Manager</span>
    </div>

    <p className="text-[10px] text-white/50 italic font-serif">
      {t("footer.tagline")}
    </p>

    <nav className="flex items-center gap-2.5 text-[9px] uppercase tracking-wider text-white/60 whitespace-nowrap">
      {LEGAL_ORDER.map((key, i) => (
        <span key={key} className="flex items-center gap-2.5">
          {i > 0 && <span aria-hidden>·</span>}
          <a
            href={LEGAL_LINKS[key]}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            {tc(`legal.${key}`)}
          </a>
        </span>
      ))}
    </nav>
  </footer>
  );
}
