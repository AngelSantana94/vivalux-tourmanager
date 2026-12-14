import type { ReactNode } from "react";

// Tarjeta base: fondo blanco, esquinas grandes y sombra suave.
export default function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white border border-slate-100 rounded-3xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_30px_-14px_rgba(15,23,42,0.10)] ${className}`}
    >
      {children}
    </div>
  );
}
