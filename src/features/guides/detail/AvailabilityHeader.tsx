import { Calendar as CalendarIcon, CalendarPlus, CalendarX, StickyNote } from "lucide-react";
import type { AvailabilityStatus } from "../../../shared/domain/availability";

// Cabecera de la sección de disponibilidad: título, contadores y los botones
// de añadir disponibilidad, añadir nota y bloquear fechas.
export default function AvailabilityHeader({
  guideName,
  stats,
  onOpenPicker,
  onOpenNotePicker,
}: {
  guideName: string;
  stats: { available: number; blocked: number; full: number };
  onOpenPicker: (mode: AvailabilityStatus) => void;
  onOpenNotePicker: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-base-content/10 px-4 py-4 md:px-5 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">
            Gestión de Disponibilidad & Calendario
          </h2>
        </div>

        <p className="mt-1 text-xs text-base-content/50">
          Gestiona la disponibilidad de {guideName}.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="stats stats-horizontal border border-base-content/10 bg-base-200/40 shadow-none">
          <div className="stat px-3 py-2">
            <div className="stat-title text-[10px]">Disponibles</div>
            <div className="stat-value text-lg text-success">
              {stats.available}
            </div>
          </div>

          <div className="stat px-3 py-2">
            <div className="stat-title text-[10px]">Bloqueados</div>
            <div className="stat-value text-lg text-error">{stats.blocked}</div>
          </div>

          <div className="stat px-3 py-2">
            <div className="stat-title text-[10px]">FULL</div>
            <div className="stat-value text-lg text-primary">{stats.full}</div>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-sm btn-primary rounded-xl"
          onClick={() => onOpenPicker("available")}
        >
          <CalendarPlus className="h-4 w-4" />
          <span className="hidden sm:inline">Añadir disponibilidad</span>
          <span className="sm:hidden">Añadir</span>
        </button>

        <button
          type="button"
          className="btn btn-sm btn-outline rounded-xl border-sky-300 text-sky-600 hover:border-sky-500 hover:bg-sky-500 hover:text-white"
          onClick={onOpenNotePicker}
        >
          <StickyNote className="h-4 w-4" />
          <span className="hidden sm:inline">Añadir nota</span>
          <span className="sm:hidden">Nota</span>
        </button>

        <button
          type="button"
          className="btn btn-sm btn-outline btn-error rounded-xl"
          onClick={() => onOpenPicker("blocked")}
        >
          <CalendarX className="h-4 w-4" />
          <span className="hidden sm:inline">Bloquear fechas</span>
          <span className="sm:hidden">Bloquear</span>
        </button>
      </div>
    </div>
  );
}
