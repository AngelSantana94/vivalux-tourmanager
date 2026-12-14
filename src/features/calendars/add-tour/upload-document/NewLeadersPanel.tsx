import { Loader2, UserPlus } from "lucide-react";
import type { DocumentNewLeader } from "../../services/documentTours.types";

// ─── "NUEVO EN LA BASE DE DATOS" (verde) ────────────────────────────────────
// Tour leaders del Excel que no existen todavía. Hay que añadirlos (o
// corregirlos con "¿Es el mismo?") antes de poder confirmar.
export default function NewLeadersPanel({
  leaders,
  adding,
  onAdd,
  onUseSimilar,
}: {
  leaders: DocumentNewLeader[];
  adding: boolean;
  onAdd: (list: DocumentNewLeader[]) => void;
  onUseSimilar: (leader: DocumentNewLeader, name: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-2.5 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-emerald-800 flex-1">
          Nuevo en la base de datos
        </span>
        {leaders.length > 1 && (
          <button
            type="button"
            disabled={adding}
            onClick={() => onAdd(leaders)}
            className="btn btn-primary btn-xs gap-1"
          >
            {adding && <Loader2 size={12} className="animate-spin" />}
            Añadir todos los guías
          </button>
        )}
      </div>

      {leaders.map((l) => (
        <div
          key={l.name}
          className="rounded-xl bg-white border border-emerald-100 px-2.5 py-2"
        >
          <div className="flex items-start gap-2">
            <UserPlus size={15} className="text-emerald-600 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold break-words">{l.name}</p>
              <p className="text-xs text-neutral-500">
                Tour leader nuevo
                {l.phone ? ` · ${l.phone}` : ""} · {l.rows.length} tour
                {l.rows.length !== 1 ? "s" : ""}
              </p>
            </div>
            <button
              type="button"
              disabled={adding}
              onClick={() => onAdd([l])}
              className="btn btn-primary btn-xs shrink-0"
            >
              Añadir
            </button>
          </div>
          {l.similar.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">
              <span className="text-xs text-neutral-500">¿Es el mismo?</span>
              {l.similar.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={adding}
                  onClick={() => onUseSimilar(l, s)}
                  className="btn btn-outline btn-xs"
                >
                  Usar «{s}»
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      <p className="text-xs text-emerald-800">
        Añade los tour leaders nuevos (o corrígelos) para poder confirmar.
      </p>
    </div>
  );
}
