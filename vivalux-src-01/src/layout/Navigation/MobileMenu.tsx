import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  Users,
  User,
  Calendar,
  SlidersHorizontal,
  Receipt,
  FileText,
  Ticket,
  ShieldCheck,
} from "lucide-react";
import type { ActiveView } from "../DashboardLayout";
import { useAuth } from "../../login/AuthContext";

interface Props {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
}

const navItems = [
  { id: "metricas", label: "metrics", icon: BarChart3 },
  { id: "guias", label: "guides", icon: Users },
  { id: "calendario", label: "calendar", icon: Calendar },
  { id: "disponibilidad", label: "availabilityShort", icon: SlidersHorizontal },
] as const;

const billingItems = [
  { id: "facturacion", label: "invoice", icon: FileText, adminOnly: false },
  { id: "voucher", label: "voucher", icon: Ticket, adminOnly: false },
  {
    id: "voucheradmin",
    label: "voucherAdmin",
    icon: ShieldCheck,
    adminOnly: true,
  },
] as const;

export default function MobileMenu({ activeView, onNavigate }: Props) {
  const { t } = useTranslation("mobileMenu");
  const { isAdmin } = useAuth();
  const [billingOpen, setBillingOpen] = useState(false);

  // Los guías no ven las opciones marcadas como solo admin.
  const visibleBilling = billingItems.filter(
    (item) => !item.adminOnly || isAdmin,
  );

  const billingActive = visibleBilling.some((item) => item.id === activeView);

  const go = (view: ActiveView) => {
    setBillingOpen(false);
    onNavigate(view);
  };

  return (
    <>
      {/* Cierra el submenú al tocar fuera */}
      {billingOpen && (
        <div
          className="fixed inset-0 z-30 lg:hidden"
          onClick={() => setBillingOpen(false)}
        />
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-base-100 backdrop-blur-md border-t border-base-content/10 flex items-center justify-around px-1 lg:hidden">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          // Para un guía, "Guías" es solo su propio perfil.
          const isProfileForGuide = item.id === "guias" && !isAdmin;
          const label = isProfileForGuide ? t("profile") : t(item.label);
          const Icon = isProfileForGuide ? User : item.icon;

          return (
            <button
              key={item.id}
              onClick={() => go(item.id)}
              className={`flex flex-col items-center justify-center flex-1 py-1 mx-0.5 rounded-xl transition-all duration-200 ${
                isActive
                  ? "text-primary font-bold bg-primary/15 shadow-sm"
                  : "opacity-60 hover:opacity-100"
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />

              <span className="text-[10px] mt-1 tracking-tight">{label}</span>
            </button>
          );
        })}

        {/* Facturación: abre el submenú de facturas y vouchers */}
        <button
          onClick={() => setBillingOpen((open) => !open)}
          aria-expanded={billingOpen}
          className={`flex flex-col items-center justify-center flex-1 py-1 mx-0.5 rounded-xl transition-all duration-200 ${
            billingActive || billingOpen
              ? "text-primary font-bold bg-primary/15 shadow-sm"
              : "opacity-60 hover:opacity-100"
          }`}
        >
          <Receipt
            size={20}
            strokeWidth={billingActive || billingOpen ? 2.5 : 2}
          />

          <span className="text-[10px] mt-1 tracking-tight">
            {t("billing")}
          </span>
        </button>

        {/* Submenú de facturación */}
        {billingOpen && (
          <div className="absolute right-2 bottom-full mb-2 w-44 rounded-2xl bg-base-100 border border-base-content/10 shadow-lg p-1.5 flex flex-col gap-1">
            {visibleBilling.map((item) => {
              const isActive = activeView === item.id;
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  onClick={() => go(item.id)}
                  className={`flex items-center gap-2.5 py-2.5 px-3 rounded-xl text-sm transition-all duration-200 ${
                    isActive
                      ? "bg-primary/15 text-primary font-semibold shadow-sm"
                      : "hover:bg-base-200"
                  }`}
                >
                  <Icon size={18} strokeWidth={isActive ? 2.5 : 2} />

                  {t(item.label)}
                </button>
              );
            })}
          </div>
        )}
      </nav>
    </>
  );
}
