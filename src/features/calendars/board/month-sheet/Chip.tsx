import type { ReactNode } from "react";

// Filtro rápido de la barra superior (Todos, un estado, Sin guía).
export default function Chip({
  active,
  onClick,
  children,
  dot,
  tone,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  dot?: string;
  tone?: "warn";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs border transition-colors",
        active
          ? "bg-base-content text-base-100 border-base-content"
          : tone === "warn"
            ? "border-rose-300 text-rose-700 hover:bg-rose-50"
            : "border-base-content/15 text-base-content/70 hover:bg-base-200",
      ].join(" ")}
    >
      {dot && <span className={`size-2 rounded-full ${dot}`} />}
      {children}
    </button>
  );
}
