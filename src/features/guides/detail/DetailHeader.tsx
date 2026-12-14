import { ArrowLeft } from "lucide-react";
import { SURFACE } from "./constants";

// Barra superior con el botón Volver (solo admin).
export default function DetailHeader({
  name,
  onBack,
}: {
  name: string;
  onBack: () => void;
}) {
  return (
    <header
      className={`flex shrink-0 items-center gap-3 border-b border-base-content/10 px-3 py-2.5 md:px-6 ${SURFACE}`}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label="Volver a la lista de guías"
        className="group inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-base-content/10 bg-base-200/60 px-2.5 text-sm font-bold transition hover:border-primary/30 hover:bg-primary/10 hover:text-primary active:scale-95 md:px-4"
      >
        <ArrowLeft className="h-5 w-5 transition-transform duration-200 group-hover:-translate-x-0.5" />
        <span className="hidden md:inline">Volver</span>
      </button>

      <div className="min-w-0 leading-tight">
        <p className="text-[10px] font-bold uppercase tracking-widest text-base-content/40">
          Perfil del guía
        </p>
        <p className="hidden truncate text-sm font-black tracking-tight md:block">
          {name}
        </p>
      </div>
    </header>
  );
}
