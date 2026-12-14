import { AlertTriangle } from "lucide-react";
import { formatDay } from "../formatDay";
import type {
  DocumentAgenda,
  DocumentNewLeader,
  DocumentPlanRow,
  DocumentSheetResult,
} from "../../services/documentTours.types";
import AgendaPicker from "./AgendaPicker";
import { PX } from "./constants";
import { isEdited } from "./helpers";
import NewLeadersPanel from "./NewLeadersPanel";
import TourCard from "./TourCard";
import type { Item, SheetState } from "./types";

// ─── VISTA PREVIA ───────────────────────────────────────────────────────────
// Arriba: agenda, hoja del Excel, contadores y avisos. Debajo: los tours
// agrupados por fecha (editables).
export default function PreviewPanel({
  agenda,
  onAgenda,
  disabled,
  sheetNames,
  sheets,
  selectedSheet,
  onSelectSheet,
  result,
  items,
  groups,
  editedCount,
  pendingLeaders,
  newLeaderRows,
  adding,
  onAddLeaders,
  onUseSimilar,
  onEdit,
}: {
  agenda: DocumentAgenda;
  onAgenda: (a: DocumentAgenda) => void;
  disabled: boolean;
  sheetNames: string[];
  sheets: Record<string, SheetState>;
  selectedSheet: string;
  onSelectSheet: (name: string) => void;
  result: DocumentSheetResult | undefined;
  items: Item[];
  groups: [string, DocumentPlanRow[]][];
  editedCount: number;
  pendingLeaders: DocumentNewLeader[];
  newLeaderRows: Set<number>;
  adding: boolean;
  onAddLeaders: (list: DocumentNewLeader[]) => void;
  onUseSimilar: (leader: DocumentNewLeader, name: string) => void;
  onEdit: (index: number) => void;
}) {
  return (
    <div className="flex flex-col">
      <div
        className={`${PX} py-3 border-b border-neutral-100 flex flex-col gap-2`}
      >
        <AgendaPicker value={agenda} onChange={onAgenda} disabled={disabled} />

        {sheetNames.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-neutral-500 shrink-0">Hoja:</span>
            <select
              value={selectedSheet}
              onChange={(e) => onSelectSheet(e.target.value)}
              className="select select-bordered select-sm flex-1 rounded-xl bg-white border-neutral-300"
            >
              {sheetNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                  {sheets[name]?.result.rowCount != null
                    ? ` (${sheets[name].result.rowCount} tours)`
                    : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        {result?.error && (
          <div className="flex items-center gap-2 text-sm text-error bg-error/10 rounded-2xl px-3 py-2">
            <AlertTriangle size={15} className="shrink-0" />
            {result.error}
          </div>
        )}

        {result && !result.error && (
          <>
            <div className="flex flex-wrap gap-2">
              {result.format === "eme" && (
                <span className="badge badge-outline gap-1">
                  Formato EME Travel
                </span>
              )}
              {(
                [
                  ["Nuevos", result.summary.toInsert, "badge-success"],
                  ["A completar", result.summary.toFill, "badge-info"],
                  ["Ya existen", result.summary.unchanged, "badge-ghost"],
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

            {pendingLeaders.length > 0 && (
              <NewLeadersPanel
                leaders={pendingLeaders}
                adding={adding}
                onAdd={onAddLeaders}
                onUseSimilar={onUseSimilar}
              />
            )}

            {/* Avisos (amarillo) */}
            {result.blockedMonths.map((b) => (
              <div
                key={b.month}
                className="flex items-start gap-2 text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2"
              >
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{b.message}</span>
              </div>
            ))}
            {result.missingColumns.length > 0 && (
              <div className="flex items-start gap-2 text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>
                  Columnas no encontradas: {result.missingColumns.join(", ")}
                </span>
              </div>
            )}
            {result.skipped.length > 0 && (
              <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2 max-h-24 overflow-y-auto">
                {result.skipped.length} fila
                {result.skipped.length !== 1 ? "s" : ""} omitida
                {result.skipped.length !== 1 ? "s" : ""}:{" "}
                {result.skipped
                  .map((s) => `fila ${s.row} (${s.reason})`)
                  .join(" · ")}
              </div>
            )}
          </>
        )}
      </div>

      {groups.map(([day, rows]) => (
        <section key={day}>
          <h3
            className={`${PX} sm:!px-4 py-1.5 bg-neutral-50 text-[11px] font-extrabold uppercase tracking-[0.08em] text-neutral-600 sticky top-0 z-10`}
          >
            {formatDay(day)}
          </h3>
          {rows.map((r) => (
            <TourCard
              key={r.index}
              row={r}
              edited={!!items[r.index] && isEdited(items[r.index])}
              newLeader={newLeaderRows.has(r.index)}
              onEdit={() => onEdit(r.index)}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
