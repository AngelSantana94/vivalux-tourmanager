import Avatar from "../../../shared/ui/Avatar";
import { useGrow } from "../hooks/useGrow";
import type { GuideCountRow } from "../services/metrics.adapter";
import AnimatedNumber from "./AnimatedNumber";

// Barra en 4 tramos (lead + back-up 1, 2 y 3). Paleta fría: violeta, azul,
// turquesa y gris para el back-up 3.
const GUIDE_SLOTS = [
  { key: "lead", label: "Lead", color: "#7c3aed" },
  { key: "backup1", label: "Back-up 1", color: "#3b82f6" },
  { key: "backup2", label: "Back-up 2", color: "#14b8a6" },
  { key: "backup3", label: "Back-up 3", color: "#cbd5e1" },
] as const;

export default function GuideRankList({
  rows,
  emptyText = "Todavía no hay tours hechos.",
  maxHeightClass = "max-h-80",
}: {
  rows: GuideCountRow[];
  emptyText?: string;
  maxHeightClass?: string;
}) {
  const grown = useGrow();
  const max = rows[0]?.tours || 1;

  if (rows.length === 0) {
    return <p className="text-xs text-slate-400">{emptyText}</p>;
  }

  return (
    <div className="min-w-0 flex flex-col gap-3">
      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {GUIDE_SLOTS.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: s.color }}
            />
            <span className="text-[11px] text-slate-500">{s.label}</span>
          </div>
        ))}
      </div>

      <div
        className={`flex flex-col gap-4 ${maxHeightClass} overflow-y-auto pr-1`}
      >
        {rows.map((row, i) => (
          <div key={row.key} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {/* Foto o inicial, con el puesto del ranking en la esquina */}
                <div className="relative shrink-0">
                  <Avatar
                    profile={{ name: row.name, photoUrl: row.photoUrl }}
                    size={32}
                    compact
                  />
                  <span
                    className="absolute -bottom-1 -right-1 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center text-[9px] font-black tabular-nums ring-2 ring-white"
                    style={
                      i < 3
                        ? { background: "#7c3aed", color: "#fff" }
                        : { background: "#e2e8f0", color: "#64748b" }
                    }
                  >
                    {i + 1}
                  </span>
                </div>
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

            {/* El ancho total es proporcional a los tours; cada tramo, a lo
                que hizo en cada puesto */}
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full overflow-hidden flex"
                style={{
                  width: grown
                    ? `${Math.max(3, Math.round((row.tours / max) * 100))}%`
                    : "0%",
                  transition: `width 1200ms cubic-bezier(0.22, 1, 0.36, 1) ${
                    Math.min(i, 10) * 40
                  }ms`,
                }}
              >
                {GUIDE_SLOTS.filter((s) => row[s.key] > 0).map((s) => (
                  <div
                    key={s.key}
                    title={`${s.label}: ${row[s.key]}`}
                    className="h-full border-r-2 border-white last:border-r-0"
                    style={{
                      flexGrow: row[s.key],
                      flexBasis: 0,
                      background: s.color,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Desglose legible también en móvil (solo puestos con tours) */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-10">
              {GUIDE_SLOTS.filter((s) => row[s.key] > 0).map((s) => (
                <span
                  key={s.key}
                  className="inline-flex items-center gap-1 text-[10px] text-slate-400 tabular-nums"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: s.color }}
                  />
                  {s.label} <b className="text-slate-500">{row[s.key]}</b>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
