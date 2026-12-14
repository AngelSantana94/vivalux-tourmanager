import { useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import Card from "../../../shared/ui/Card";

// Sección plegable de métricas (con flecha en círculo).
export default function CollapsibleSection({
  title,
  subtitle,
  icon: Icon,
  accent = "#64748b",
  defaultOpen = true,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  accent?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="group w-full flex items-center gap-3 px-4 sm:px-5 py-4 text-left hover:bg-slate-50/70 active:bg-slate-50 transition-colors"
      >
        {Icon && (
          <div
            className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center"
            style={{ background: `${accent}18`, color: accent }}
          >
            <Icon size={18} />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <h2 className="text-[13px] font-extrabold uppercase tracking-[0.12em] text-slate-700 truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
        <span
          className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center transition-all duration-300 ${
            open
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
          }`}
        >
          <ChevronDown
            size={16}
            className={`transition-transform duration-300 ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>
      <div
        className={`grid transition-all duration-300 ease-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-4 sm:px-5 pb-5 pt-1">{children}</div>
        </div>
      </div>
    </Card>
  );
}
