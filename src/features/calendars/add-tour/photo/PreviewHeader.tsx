import { AlertTriangle } from "lucide-react";
import type {
  PhotoNewLeader,
  PhotoPreview,
  PhotoReadResult,
} from "../../services/tourPhoto.types";
import { FIELD_LABELS, PX } from "./constants";
import NewInDbPanel from "./NewInDbPanel";

type NewTourType = PhotoPreview["newTourTypes"][number];

// Cabecera de la vista previa: resumen en chips, lo nuevo en la BD y los avisos
// de la lectura (columnas que faltan o que no se reconocen).
export default function PreviewHeader({
  preview,
  read,
  editedCount,
  pendingLeaders,
  pendingTypes,
  adding,
  onAddLeaders,
  onUseSimilar,
  onAcceptType,
}: {
  preview: PhotoPreview;
  read: PhotoReadResult;
  editedCount: number;
  pendingLeaders: PhotoNewLeader[];
  pendingTypes: NewTourType[];
  adding: boolean;
  onAddLeaders: (list: PhotoNewLeader[]) => void;
  onUseSimilar: (leader: PhotoNewLeader, name: string) => void;
  onAcceptType: (name: string) => void;
}) {
  return (
    <div className={`${PX} py-3 border-b border-neutral-100 flex flex-col gap-2`}>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["Nuevos", preview.summary.toInsert, "badge-success"],
            ["A completar", preview.summary.toFill, "badge-info"],
            ["Ya existen", preview.summary.unchanged, "badge-ghost"],
            ["Rechazados", preview.summary.rejected, "badge-error"],
          ] as [string, number, string][]
        )
          .filter(([, n]) => n > 0)
          .map(([l, n, cls]) => (
            <span key={l} className={`badge ${cls} gap-1`}>
              <strong>{n}</strong> {l}
            </span>
          ))}
      </div>
      {editedCount > 0 && (
        <p className="text-xs text-primary">
          {editedCount} tour{editedCount === 1 ? "" : "s"} editado
          {editedCount === 1 ? "" : "s"} a mano.
        </p>
      )}

      {/* Por añadir a la BD (verde) */}
      <NewInDbPanel
        leaders={pendingLeaders}
        tourTypes={pendingTypes}
        adding={adding}
        onAddLeaders={onAddLeaders}
        onUseSimilar={onUseSimilar}
        onAcceptType={onAcceptType}
      />

      {/* Avisos (amarillo) */}
      {read.cancelledCount > 0 && (
        <p className="text-xs text-neutral-500">
          {read.cancelledCount} tour
          {read.cancelledCount !== 1 ? "s" : ""} tachado
          {read.cancelledCount !== 1 ? "s" : ""} omitido
          {read.cancelledCount !== 1 ? "s" : ""}.
        </p>
      )}
      {read.missingColumns.length > 0 && (
        <div className="flex items-start gap-2 text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>
            Columnas no encontradas:{" "}
            {read.missingColumns.map((f) => FIELD_LABELS[f]).join(", ")}
          </span>
        </div>
      )}
      {read.unknownColumns.length > 0 && (
        <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2 space-y-1">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle size={14} className="shrink-0" />
            Columnas nuevas sin procesar (revisar con el desarrollador):
          </div>
          {read.unknownColumns.map((c) => (
            <div key={c.position} className="pl-6">
              Columna {c.position}: {c.description}
              {c.sample_values.length > 0 && ` (${c.sample_values.join(", ")})`}
            </div>
          ))}
        </div>
      )}
      {(preview.summary.generatedIds > 0 ||
        preview.summary.withoutOperator > 0) && (
        <p className="text-xs text-neutral-500">
          {preview.summary.generatedIds > 0 &&
            `${preview.summary.generatedIds} con ID generado`}
          {preview.summary.generatedIds > 0 &&
            preview.summary.withoutOperator > 0 &&
            " · "}
          {preview.summary.withoutOperator > 0 &&
            `${preview.summary.withoutOperator} sin operador`}
        </p>
      )}
    </div>
  );
}
