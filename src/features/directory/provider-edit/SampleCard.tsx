import type { CSSProperties } from "react";

// Tarjeta de muestra con la misma forma que las del tablero.
export function SampleCard({
  label,
  name,
  style,
}: {
  label: string;
  name: string;
  style: CSSProperties;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] font-bold uppercase tracking-wide opacity-40">
        {label}
      </span>
      <div
        className="rounded-2xl px-4 py-3 flex flex-col gap-1.5 text-white shadow-md transition-[background] duration-200"
        style={style}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-bold truncate">{name}</span>
          <span className="text-sm font-bold opacity-90 shrink-0">12 pax</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs opacity-80 truncate">Tour privado</span>
          <span className="text-[10px] font-bold rounded-full bg-white/90 text-emerald-700 px-2 py-0.5 shrink-0 [text-shadow:none]">
            Confirmado
          </span>
        </div>
      </div>
    </div>
  );
}
