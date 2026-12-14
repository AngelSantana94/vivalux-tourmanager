import { useTranslation } from "react-i18next";
import { HelpCircle } from "lucide-react";
import { LEGAL_LINKS, LEGAL_ORDER } from "./constants";

// Ayuda y enlaces legales en móvil: header y footer solo se ven desde md.
export default function MobileLinks({ onHelp }: { onHelp: () => void }) {
  const { t } = useTranslation("login");
  const { t: tc } = useTranslation("common");

  return (
        <div className="md:hidden flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onHelp}
            className="flex items-center gap-1.5 text-[11px] text-white/90 hover:text-white transition-colors"
          >
            <HelpCircle size={14} />
            <span>{t("header.help")}</span>
          </button>

          <nav className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-white/80">
            {LEGAL_ORDER.map((key) => (
              <a
                key={key}
                href={LEGAL_LINKS[key]}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white underline-offset-2 hover:underline"
              >
                {tc(`legal.${key}`)}
              </a>
            ))}
          </nav>
        </div>
  );
}
