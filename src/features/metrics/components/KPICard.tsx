import type { LucideIcon } from "lucide-react";
import Card from "../../../shared/ui/Card";
import AnimatedNumber from "./AnimatedNumber";

export default function KPICard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
  delay = 0,
}: {
  label: string;
  value: number;
  sub?: string;
  icon: LucideIcon;
  accent: string;
  delay?: number;
}) {
  return (
    <Card className="relative overflow-hidden p-4 sm:p-5 flex flex-col gap-4 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300">
      {/* Resplandor decorativo del color del KPI */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full opacity-[0.14] blur-2xl"
        style={{ background: accent }}
      />

      <div className="relative flex items-center justify-between gap-2">
        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 leading-tight">
          {label}
        </span>
        <div
          className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center text-white"
          style={{
            background: `linear-gradient(135deg, ${accent}, ${accent}cc)`,
            boxShadow: `0 8px 18px -8px ${accent}`,
          }}
        >
          <Icon size={18} />
        </div>
      </div>

      <div className="relative flex items-end gap-2 flex-wrap">
        <span className="text-4xl font-black leading-none text-slate-900 tabular-nums tracking-tight">
          <AnimatedNumber value={value} delay={delay} />
        </span>
        {sub && (
          <span
            className="text-[11px] font-semibold rounded-full px-2 py-0.5 mb-0.5"
            style={{ background: `${accent}14`, color: accent }}
          >
            {sub}
          </span>
        )}
      </div>
    </Card>
  );
}
