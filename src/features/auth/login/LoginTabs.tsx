import { useTranslation } from "react-i18next";
import type { Mode } from "./constants";

interface Props {
  mode: Mode;
  onChange: (next: Mode) => void;
}

export default function LoginTabs({ mode, onChange }: Props) {
  const { t } = useTranslation("login");

  return (
          <div className="flex border-b border-gray-100 mb-4 text-xs">
            <button
              type="button"
              onClick={() => onChange("login")}
              className={[
                "flex-1 py-1.5 font-semibold text-center transition-colors",
                mode === "login"
                  ? "text-[var(--primary)] border-b-2 border-[var(--primary)]"
                  : "text-gray-400 hover:text-gray-600",
              ].join(" ")}
            >
              {t("tabs.login")}
            </button>

            <button
              type="button"
              onClick={() => onChange("signup")}
              className={[
                "flex-1 py-1.5 font-semibold text-center transition-colors",
                mode === "signup"
                  ? "text-[var(--primary)] border-b-2 border-[var(--primary)]"
                  : "text-gray-400 hover:text-gray-600",
              ].join(" ")}
            >
              {t("tabs.signup")}
            </button>
          </div>
  );
}
