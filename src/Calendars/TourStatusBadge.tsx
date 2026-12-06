import {
  Clock,
  Check,
  CheckCheck,
  Ban,
  Info,
  type LucideIcon,
} from "lucide-react";

// ─── ESTADOS DEL TOUR: icono + colores (un solo sitio) ──────────────────────
// Para cambiar un color o un icono, se toca solo aquí y se actualizan la
// página del tour y las tarjetas del calendario.
export const STATUS_STYLES: Record<
  string,
  { Icon: LucideIcon; classes: string }
> = {
  Pendiente: { Icon: Clock, classes: "bg-amber-500 text-white" },
  Confirmado: { Icon: Check, classes: "bg-green-400 text-green-950" },
  Cancelado: { Icon: Ban, classes: "bg-red-500 text-white" },
  Finalizado: { Icon: CheckCheck, classes: "bg-emerald-700 text-white" },
};

// Por si algún tour trae un estado que no está en la lista.
const FALLBACK_STATUS_STYLE = {
  Icon: Info,
  classes: "bg-slate-500 text-white",
};

interface TourStatusBadgeProps {
  status: string;
  /** Solo el icono, en un círculo (para tarjetas). */
  iconOnly?: boolean;
  /** "sm" para tarjetas (círculo pequeño, o etiqueta compacta con nombre). */
  size?: "sm" | "md";
  className?: string;
}

export function TourStatusBadge({
  status,
  iconOnly = false,
  size = "md",
  className = "",
}: TourStatusBadgeProps) {
  const { Icon, classes } = STATUS_STYLES[status] ?? FALLBACK_STATUS_STYLE;

  const dimensions = iconOnly
    ? size === "sm"
      ? "w-[18px] h-[18px]"
      : "w-6 h-6"
    : size === "sm"
      ? "text-[11px] px-2.5 py-1"
      : "text-xs px-3 py-1.5";
  const iconSize = iconOnly
    ? size === "sm"
      ? 11
      : 14
    : size === "sm"
      ? 12
      : 13;

  return (
    <span
      title={status}
      aria-label={status}
      className={[
        "inline-flex items-center justify-center gap-1.5 rounded-full font-bold shrink-0",
        dimensions,
        classes,
        className,
      ].join(" ")}
    >
      <Icon size={iconSize} strokeWidth={2.5} />
      {!iconOnly && status}
    </span>
  );
}
