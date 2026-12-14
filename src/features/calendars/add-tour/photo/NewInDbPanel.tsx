import { Loader2, Tag, UserPlus } from "lucide-react";
import type {
  PhotoNewLeader,
  PhotoPreview,
} from "../../services/tourPhoto.types";

type NewTourType = PhotoPreview["newTourTypes"][number];

// "Nuevo en la base de datos" (verde): tour leaders y tipos de tour que no
// existen todavía. Los guías hay que añadirlos (o corregirlos) para confirmar.
export default function NewInDbPanel({
  leaders,
  tourTypes,
  adding,
  onAddLeaders,
  onUseSimilar,
  onAcceptType,
}: {
  leaders: PhotoNewLeader[];
  tourTypes: NewTourType[];
  adding: boolean;
  onAddLeaders: (list: PhotoNewLeader[]) => void;
  onUseSimilar: (leader: PhotoNewLeader, name: string) => void;
  onAcceptType: (name: string) => void;
}) {
  if (leaders.length === 0 && tourTypes.length === 0) return null;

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
            onClick={() => onAddLeaders(leaders)}
            className="btn btn-primary btn-xs gap-1"
          >
            {adding && <Loader2 size={12} className="animate-spin" />}
            Añadir todos los guías
          </button>
        )}
      </div>

      {leaders.map((l) => (
        <div
          key={`l-${l.name}`}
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
              onClick={() => onAddLeaders([l])}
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

      {tourTypes.map((t) => (
        <div
          key={`t-${t.name}`}
          className="rounded-xl bg-white border border-emerald-100 px-2.5 py-2 flex items-start gap-2"
        >
          <Tag size={15} className="text-emerald-600 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold break-words">{t.name}</p>
            <p className="text-xs text-neutral-500">
              Tipo de tour nuevo · {t.rows.length} tour
              {t.rows.length !== 1 ? "s" : ""}. Se crea con el tour; si es un
              error de lectura, edítalo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onAcceptType(t.name)}
            className="btn btn-primary btn-xs shrink-0"
          >
            Aceptar
          </button>
        </div>
      ))}

      {leaders.length > 0 && (
        <p className="text-xs text-emerald-800">
          Añade los tour leaders nuevos (o corrígelos) para poder confirmar.
        </p>
      )}
    </div>
  );
}
