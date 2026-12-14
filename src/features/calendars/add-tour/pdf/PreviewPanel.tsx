import { Plus } from "lucide-react";
import { formatDay } from "../formatDay";
import type {
  PdfPreview,
  PdfPreviewRow,
  PdfSettings,
} from "../../services/pdfTours.types";
import { PX } from "./constants";
import DayRow from "./DayRow";
import { isEdited } from "./helpers";
import RejectedItem from "./RejectedItem";
import SettingsCard from "./SettingsCard";
import type { Item } from "./types";

// ─── VISTA PREVIA ───────────────────────────────────────────────────────────
// Arriba: ajustes, código de expediente, contadores y avisos. Debajo: los días
// agrupados por fecha (editables) y los rechazados.
export default function PreviewPanel({
  preview,
  items,
  groups,
  settings,
  onSettings,
  onCommitSettings,
  disabled,
  refreshing,
  fileCode,
  onFileCode,
  onApplyFileCode,
  editedCount,
  newLeaderNames,
  onEdit,
  onAddDay,
}: {
  preview: PdfPreview;
  items: Item[];
  groups: [string, PdfPreviewRow[]][];
  settings: PdfSettings;
  onSettings: (s: PdfSettings) => void;
  onCommitSettings: (s: PdfSettings) => void;
  disabled: boolean;
  refreshing: boolean;
  fileCode: string;
  onFileCode: (v: string) => void;
  onApplyFileCode: () => void;
  editedCount: number;
  newLeaderNames: Set<string>;
  onEdit: (index: number) => void;
  onAddDay: () => void;
}) {
  return (
    <div className="flex flex-col">
      <div
        className={`${PX} py-3 border-b border-neutral-100 flex flex-col gap-2`}
      >
        <SettingsCard
          settings={settings}
          disabled={disabled || refreshing}
          onChange={onSettings}
          onCommit={onCommitSettings}
        />

        <div className="flex items-end gap-2">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="pdf-code"
              className="text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block"
            >
              Código de expediente
            </label>
            <input
              id="pdf-code"
              value={fileCode}
              onChange={(e) => onFileCode(e.target.value)}
              placeholder="Sin código: se generan IDs TM-…"
              className="input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300 font-mono"
            />
          </div>
          <button
            type="button"
            onClick={onApplyFileCode}
            disabled={!fileCode.trim() || refreshing}
            className="btn btn-outline btn-sm"
          >
            Aplicar a los IDs
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ["Nuevos", preview.summary.toInsert, "badge-success"],
              ["A actualizar", preview.summary.toUpdate, "badge-warning"],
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
            {editedCount} día{editedCount === 1 ? "" : "s"} editado
            {editedCount === 1 ? "" : "s"} a mano.
          </p>
        )}

        {(preview.newOperator || preview.newLeaders.length > 0) && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 flex flex-col gap-0.5">
            <span className="font-bold">Se crearán al confirmar:</span>
            {preview.newOperator && (
              <span>Operador nuevo: {settings.operator}</span>
            )}
            {preview.newLeaders.map((n) => (
              <span key={n}>Tour leader nuevo: {n}</span>
            ))}
          </div>
        )}

        {preview.summary.generatedIds > 0 && (
          <p className="text-xs text-neutral-500">
            {preview.summary.generatedIds} con ID generado.
          </p>
        )}
      </div>

      {groups.map(([day, rows]) => (
        <section key={day}>
          <h3
            className={`${PX} sm:!px-4 py-1.5 bg-neutral-50 text-[11px] font-extrabold uppercase tracking-[0.08em] text-neutral-600 sticky top-0 z-10`}
          >
            {formatDay(day, true)}
          </h3>
          {rows.map((r) => (
            <DayRow
              key={r.index}
              row={r}
              edited={!!items[r.index] && isEdited(items[r.index])}
              newLeader={
                !!r.leaderName && newLeaderNames.has(r.leaderName.toLowerCase())
              }
              onEdit={() => onEdit(r.index)}
            />
          ))}
        </section>
      ))}

      {preview.rejected.length > 0 && (
        <section>
          <h3
            className={`${PX} sm:!px-4 py-1.5 bg-error/10 text-[11px] font-extrabold uppercase tracking-[0.08em] text-error sticky top-0 z-10`}
          >
            Rechazados (no se suben)
          </h3>
          {preview.rejected.map((r) => (
            <RejectedItem
              key={`rej-${r.index}`}
              row={r}
              onEdit={() => onEdit(r.index)}
            />
          ))}
        </section>
      )}

      <div className={`${PX} py-3`}>
        <button
          type="button"
          onClick={onAddDay}
          className="btn btn-ghost btn-sm gap-1"
        >
          <Plus size={14} /> Añadir un día que falte
        </button>
      </div>
    </div>
  );
}
