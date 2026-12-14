import { Search, X } from "lucide-react";

// Cabecera de la lista: título + buscador por nombre (solo admin).
export default function GuidesToolbar({
  search,
  onSearchChange,
}: {
  search: string;
  onSearchChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 px-3 pt-3 sm:flex-row sm:items-center sm:justify-between lg:p-0">
      <h1 className="text-2xl font-black text-base-content tracking-tight">
        Guías
      </h1>

      <label className="relative block w-full sm:w-80">
        <Search
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 opacity-40"
        />

        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onSearchChange("");
          }}
          placeholder="Buscar guía por nombre"
          aria-label="Buscar guía por nombre"
          autoComplete="off"
          className="input input-bordered h-10 w-full rounded-xl pl-10 pr-10 text-sm"
        />

        {search && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="Borrar búsqueda"
            className="btn btn-ghost btn-circle btn-xs absolute right-2 top-1/2 -translate-y-1/2"
          >
            <X size={14} />
          </button>
        )}
      </label>
    </div>
  );
}
