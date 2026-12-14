import type { ReactNode } from "react";

// ─── FILA DE INFORMACIÓN (icono en cuadro + etiqueta + valor) ───────────────
export default function InfoLine({
  icon,
  tint,
  label,
  children,
}: {
  icon: ReactNode;
  tint: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 text-left">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tint}`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-base-content/40">
          {label}
        </div>
        <div className="min-w-0 text-sm font-semibold">{children}</div>
      </div>
    </div>
  );
}
