import NotificationBell from "../../Notifications/NotificationBell";
import ProfileMenu from "./ProfilMenu";
import LanguageSwitcher from "../../i18n/LanguageSwitcher";
import { useTranslation } from "react-i18next";

export default function Navbar() {
  const { t } = useTranslation("navbar");

  return (
    <>
      {/* ── DESKTOP ── */}
      <nav className="hidden lg:flex sticky top-0 z-50 w-full h-16 shrink-0 bg-base-100 border-b border-base-content/10 items-center justify-between px-5 shadow-sm">
        <div className="flex flex-col">
          <span className="text-xl font-bold tracking-tight leading-none">
            <span className="text-primary">Tour</span>
            <span className="text-base-content">Manager</span>
          </span>
          <span className="text-[9px] font-bold tracking-widest mt-0.5 opacity-60">
            {t("managementPanel")}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <div className="scale-110 origin-right">
            <LanguageSwitcher />
          </div>
          <NotificationBell />
          <div className="pl-3 border-l border-base-content/10">
            <ProfileMenu side="right" />
          </div>
        </div>
      </nav>

      {/* ── MÓVIL ── */}
      <header className="lg:hidden sticky top-0 flex w-full h-14 shrink-0 bg-base-100 border-b border-base-content/10 items-center justify-between px-4 z-50 shadow-sm">
        <span className="text-base font-black tracking-tight">
          <span className="text-primary">Tour</span>
          <span className="text-base-content">Manager</span>
        </span>
        <div className="flex items-center gap-3">
          <div className="scale-110 origin-right">
            <LanguageSwitcher />
          </div>
          <div className="scale-110">
            <NotificationBell />
          </div>
          <ProfileMenu side="right" mobileDropDown="down" />
        </div>
      </header>
    </>
  );
}
