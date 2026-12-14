import { INPUT_CLASS } from "./constants";

// Input con icono a la izquierda (se usa solo dentro de los modales).
export default function IconInput({
  icon,
  className = "",
  ...props
}: { icon: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative flex items-center">
      <span className="absolute left-3 text-gray-400">{icon}</span>
      <input {...props} className={`${INPUT_CLASS} pr-4 ${className}`} />
    </div>
  );
}
