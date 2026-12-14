import type { ReactNode } from "react";

// Fila "icono + etiqueta + valor" del detalle desplegable de una tarjeta de tour.
export default function DetailRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 py-2 border-b border-base-content/8 last:border-none">
      <span className="mt-0.5 text-base-content/45 shrink-0">{icon}</span>
      <span className="text-[11px] font-semibold opacity-50 w-[84px] shrink-0 pt-px">
        {label}
      </span>
      <div className="text-xs font-medium min-w-0 flex-1 break-words">
        {children}
      </div>
    </div>
  );
}
