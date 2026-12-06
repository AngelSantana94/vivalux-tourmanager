import { useEffect, useState } from "react";
import {
  BarChart3,
  Users,
  User,
  Calendar,
  SlidersHorizontal,
  Receipt,
  FileText,
  Ticket,
  ChevronDown,
  ShieldCheck,
  Sun,
  Moon,
  PanelLeftOpen,
  PanelLeftClose,
  FolderOpen,
  LifeBuoy,
} from "lucide-react";
import type { ActiveView } from "../DashboardLayout";
import { useAuth } from "../../login/AuthContext";
import { useOpenTicketsCount } from "../../Support/AdminTickets";
import { useTranslation } from "react-i18next";

interface Props {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
}
interface MenuLeaf {
  name: string;
  icon: React.ElementType;
  view: ActiveView;
  adminOnly?: boolean;
}
interface MenuGroup {
  name: string;
  icon: React.ElementType;
  children: MenuLeaf[];
}
type MenuEntry = MenuLeaf | MenuGroup;

function isGroup(entry: MenuEntry): entry is MenuGroup {
  return "children" in entry;
}

const createMenuItems = (t: (key: string) => string): MenuEntry[] => {
  // Si falta la clave en el idioma activo, i18next devuelve la clave tal cual;
  // en ese caso se usa el texto de respaldo.
  const tr = (key: string, fallback: string) => {
    const v = t(key);
    return v === key ? fallback : v;
  };

  return [
    { name: t("menu.metrics"), view: "metricas", icon: BarChart3 },
    { name: t("menu.guides"), view: "guias", icon: Users },
    { name: t("menu.calendar"), view: "calendario", icon: Calendar },
    {
      name: t("menu.availability"),
      view: "disponibilidad",
      icon: SlidersHorizontal,
    },
    {
      name: t("menu.directory"),
      view: "directorio",
      icon: FolderOpen,
      adminOnly: true,
    },
    {
      name: t("menu.billing"),
      icon: Receipt,
      children: [
        { name: t("menu.invoice"), view: "facturacion", icon: FileText },
        { name: t("menu.voucher"), view: "voucher", icon: Ticket },
        {
          name: t("menu.voucherAdmin"),
          view: "voucheradmin",
          icon: ShieldCheck,
          adminOnly: true,
        },
      ],
    },
    {
      name: tr("menu.tickets", "Tickets"),
      view: "tickets",
      icon: LifeBuoy,
      adminOnly: true,
    },
  ];
};

function groupOf(view: ActiveView, menuItems: MenuEntry[]): string | null {
  for (const entry of menuItems) {
    if (isGroup(entry) && entry.children.some((c) => c.view === view))
      return entry.name;
  }
  return null;
}

type Theme = "light" | "dark";
function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const saved = localStorage.getItem("theme");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

// Solo se monta en la entrada de Tickets (que ya es solo admin), así las guías
// nunca llaman al RPC ni se suscriben al realtime.
function TicketsBadge({ collapsed }: { collapsed: boolean }) {
  const n = useOpenTicketsCount();
  if (!n) return null;
  return collapsed ? (
    <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
      {n > 9 ? "9+" : n}
    </span>
  ) : (
    <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
      {n > 99 ? "99+" : n}
    </span>
  );
}

export default function Sidebar({ activeView, onNavigate }: Props) {
  const { isAdmin } = useAuth();
  const { t, i18n } = useTranslation("sidebar");
  const menuItems = createMenuItems(t);
  const [isOpen, setIsOpen] = useState(true);
  const [openGroup, setOpenGroup] = useState<string | null>(() =>
    groupOf(activeView, menuItems),
  );
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const isDark = theme === "dark";

  useEffect(() => {
    const group = groupOf(activeView, menuItems);
    if (group) setOpenGroup(group);
  }, [activeView, i18n.resolvedLanguage]);

  const changeTheme = (next: Theme) => {
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  };

  const handleGroupClick = (name: string) => {
    if (!isOpen) {
      setIsOpen(true);
      setOpenGroup(name);
      return;
    }
    setOpenGroup((current) => (current === name ? null : name));
  };

  // Verde suave en tema claro y una variante más luminosa para mantener contraste en oscuro.
  const selectedStyle: React.CSSProperties = {
    color: isDark ? "#8bd3b4" : "#0f4c3c",
    backgroundColor: isDark
      ? "rgba(21, 98, 78, 0.24)"
      : "rgba(15, 76, 60, 0.10)",
  };

  return (
    <aside
      className={`hidden lg:flex flex-col h-screen shrink-0 sticky top-0 bg-base-100 border-r border-base-content/10 transition-all duration-300 z-30 ${
        isOpen ? "w-56" : "w-16"
      }`}
    >
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-3.5 border-b border-base-content/10 shrink-0">
        {isOpen && (
          <div className="flex flex-col overflow-hidden whitespace-nowrap">
            <h2 className="font-bold tracking-tight leading-none text-base">
              Suppliers
            </h2>
            <p className="text-[10px] opacity-50 font-medium tracking-wider mt-0.5">
              {t("header.adminPanel")}
            </p>
          </div>
        )}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="p-2 rounded-xl hover:bg-base-200 transition-colors"
          title={isOpen ? t("actions.collapseMenu") : t("actions.expandMenu")}
          aria-label={
            isOpen ? t("actions.collapseMenu") : t("actions.expandMenu")
          }
        >
          {isOpen ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
        </button>
      </div>

      {/* Navegación */}
      <div
        className={`flex-1 px-2 py-3 flex flex-col justify-between ${isOpen ? "overflow-y-auto" : "overflow-visible"}`}
      >
        <ul className="space-y-1">
          {menuItems.map((entry) => {
            if (!isGroup(entry) && entry.adminOnly && !isAdmin) return null;

            if (isGroup(entry)) {
              const groupActive = entry.children.some(
                (c) => c.view === activeView,
              );
              const expanded = isOpen && openGroup === entry.name;
              return (
                <li key={entry.name}>
                  <button
                    onClick={() => handleGroupClick(entry.name)}
                    aria-expanded={expanded}
                    className={`w-full flex items-center gap-3 py-3 px-3 rounded-xl transition-all ${groupActive ? "font-semibold" : "hover:bg-base-200 opacity-80 hover:opacity-100"} ${!isOpen ? "justify-center" : ""}`}
                    style={groupActive ? selectedStyle : undefined}
                  >
                    <entry.icon
                      size={22}
                      className="shrink-0"
                      strokeWidth={groupActive ? 2.5 : 2}
                    />
                    {isOpen && (
                      <>
                        <span className="text-sm whitespace-nowrap">
                          {entry.name}
                        </span>
                        <ChevronDown
                          size={16}
                          className={`ml-auto shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
                        />
                      </>
                    )}
                  </button>
                  {expanded && (
                    <ul className="mt-1 ml-5 pl-3 border-l border-base-content/10 space-y-1">
                      {entry.children.map((child) => {
                        if (child.adminOnly && !isAdmin) return null;
                        const isActive = activeView === child.view;
                        return (
                          <li key={child.view}>
                            <button
                              onClick={() => onNavigate(child.view)}
                              className={`w-full flex items-center gap-2.5 py-2 px-3 rounded-xl transition-all text-sm ${isActive ? "font-semibold" : "hover:bg-base-200 opacity-80 hover:opacity-100"}`}
                              style={isActive ? selectedStyle : undefined}
                            >
                              <child.icon
                                size={18}
                                className="shrink-0"
                                strokeWidth={isActive ? 2.5 : 2}
                              />
                              <span className="whitespace-nowrap">
                                {child.name}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            }

            const isActive = activeView === entry.view;
            // Para un guía, "Guías" es solo su propio perfil.
            const isGuidesEntry = entry.view === "guias";
            const label =
              isGuidesEntry && !isAdmin ? t("menu.profile") : entry.name;
            const Icon = isGuidesEntry && !isAdmin ? User : entry.icon;
            return (
              <li key={entry.view}>
                <button
                  onClick={() => onNavigate(entry.view)}
                  title={!isOpen ? label : undefined}
                  className={`relative w-full flex items-center gap-3 py-3 px-3 rounded-xl transition-all ${isActive ? "font-semibold" : "hover:bg-base-200 opacity-80 hover:opacity-100"} ${!isOpen ? "justify-center" : ""}`}
                  style={isActive ? selectedStyle : undefined}
                >
                  <Icon
                    size={22}
                    className="shrink-0"
                    strokeWidth={isActive ? 2.5 : 2}
                  />
                  {isOpen && (
                    <span className="text-sm whitespace-nowrap">{label}</span>
                  )}
                  {entry.view === "tickets" && (
                    <TicketsBadge collapsed={!isOpen} />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {/* Tema y versión */}
        <div className="pt-4 border-t border-base-content/10 space-y-2">
          {isOpen ? (
            <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-base-200 transition-colors cursor-pointer">
              <span className="flex items-center gap-3 text-sm opacity-80">
                {isDark ? (
                  <Moon size={20} className="shrink-0" />
                ) : (
                  <Sun size={20} className="shrink-0" />
                )}
                {isDark ? t("theme.dark") : t("theme.light")}
              </span>
              <input
                type="checkbox"
                className="toggle toggle-sm"
                checked={isDark}
                onChange={(e) =>
                  changeTheme(e.target.checked ? "dark" : "light")
                }
                aria-label={t("theme.activateDark")}
              />
            </label>
          ) : (
            <label
              className="swap swap-rotate w-full py-2 rounded-xl hover:bg-base-200 transition-colors cursor-pointer"
              title={isDark ? t("theme.switchLight") : t("theme.switchDark")}
            >
              <input
                type="checkbox"
                checked={isDark}
                onChange={(e) =>
                  changeTheme(e.target.checked ? "dark" : "light")
                }
                aria-label={t("theme.activateDark")}
              />
              <Moon size={20} className="swap-on" />
              <Sun size={20} className="swap-off" />
            </label>
          )}
          {isOpen && (
            <div className="pt-2 text-[10px] opacity-30 text-center font-mono italic uppercase">
              v2.0.0 - tourmanager-IA
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}