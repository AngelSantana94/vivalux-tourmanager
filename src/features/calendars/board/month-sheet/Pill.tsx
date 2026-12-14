import type { ReactNode } from "react";

// Pastilla de color (estado, franja, agenda).
export default function Pill({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center h-5 px-2 rounded-full text-[11px] font-semibold ${className}`}
    >
      {children}
    </span>
  );
}
