import { useTranslation } from "react-i18next";
import { HelpCircle } from "lucide-react";

export default function LoginHeader({ onHelp }: { onHelp: () => void }) {
  const { t } = useTranslation("login");

  return (
  <header className="relative z-20 bg-[var(--header-bg)] text-white px-5 py-2.5 lg:px-6 hidden md:flex items-center justify-between shadow-md border-b border-white/10">
    <div className="flex items-center gap-2.5">
      <img
        src="/vivalux-logo.png"
        alt="VivaLux Tour Manager"
        className="max-w-[60px] h-auto"
      />

      <span className="font-serif tracking-widest text-base lg:text-lg text-amber-200/90 font-medium">
        VIVALUX
      </span>

      <span className="text-white/30 text-sm font-light">|</span>

      <span className="text-[10px] lg:text-xs uppercase tracking-wider text-white/70 font-sans">
        Tour Manager
      </span>
    </div>

    <button
      type="button"
      onClick={onHelp}
      className="flex items-center gap-2 text-[10px] lg:text-xs text-white/80 hover:text-white transition-colors"
    >
      <span>{t("header.help")}</span>
      <HelpCircle size={15} />
    </button>
  </header>
  );
}
