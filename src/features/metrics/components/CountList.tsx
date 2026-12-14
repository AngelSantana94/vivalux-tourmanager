import { useGrow } from "../hooks/useGrow";
import type { CountRow } from "../services/metrics.adapter";
import AnimatedNumber from "./AnimatedNumber";

// Ranking horizontal (proveedor / operador).
export default function CountList({
  title,
  rows,
  accent,
  emptyText = "Todavía no hay tours hechos.",
  maxHeightClass = "max-h-80",
}: {
  title?: string;
  rows: CountRow[];
  accent: string;
  emptyText?: string;
  maxHeightClass?: string;
}) {
  const grown = useGrow();
  const max = rows[0]?.tours || 1;

  return (
    <div className="min-w-0">
      {title && (
        <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 mb-3">
          {title}
        </h3>
      )}
      {rows.length === 0 ? (
        <p className="text-xs text-slate-400">{emptyText}</p>
      ) : (
        <div
          className={`flex flex-col gap-3.5 ${maxHeightClass} overflow-y-auto pr-1`}
        >
          {rows.map((row, i) => (
            <div key={row.key} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-5 h-5 shrink-0 rounded-md flex items-center justify-center text-[10px] font-black tabular-nums"
                    style={
                      i < 3
                        ? { background: `${accent}1f`, color: accent }
                        : { background: "#f1f5f9", color: "#94a3b8" }
                    }
                  >
                    {i + 1}
                  </span>
                  <span className="text-[13px] font-medium truncate text-slate-700">
                    {row.name}
                  </span>
                </div>
                <span className="text-xs font-bold shrink-0 text-slate-900 tabular-nums">
                  <AnimatedNumber
                    value={row.tours}
                    delay={Math.min(i, 10) * 40}
                  />{" "}
                  <span className="font-medium text-slate-400">
                    {row.tours === 1 ? "tour" : "tours"}
                  </span>
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: grown
                      ? `${Math.max(3, Math.round((row.tours / max) * 100))}%`
                      : "0%",
                    background: `linear-gradient(90deg, ${accent}, ${accent}b3)`,
                    transition: `width 1200ms cubic-bezier(0.22, 1, 0.36, 1) ${
                      Math.min(i, 10) * 40
                    }ms`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
