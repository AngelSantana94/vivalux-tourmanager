import { Pencil } from "lucide-react";
import type { PhotoPreviewRow } from "../../services/tourPhoto.types";
import { ACTION_BADGE, PX } from "./constants";

// ─── FILA DE LA VISTA PREVIA ────────────────────────────────────────────────
export default function PhotoRow({
  row,
  edited,
  newLeader,
  newType,
  onEdit,
}: {
  row: PhotoPreviewRow;
  edited: boolean;
  newLeader: boolean;
  newType: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];
  const detail = [row.note, ...row.warnings].filter(Boolean).join(" · ");

  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 last:border-none ${
        row.action === "unchanged" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span
          className={`text-sm font-bold ${!row.tour_type ? "text-warning" : ""}`}
        >
          {row.tour_type ?? "Sin tipo"}
        </span>
        {row.operatorName ? (
          <span className="text-xs opacity-60">
            · {row.operatorName}
            {row.operatorSource === "type" ? " (por tipo)" : ""}
          </span>
        ) : (
          <span className="text-xs text-warning">· Sin operador</span>
        )}
        {newType && (
          <span className="badge badge-xs border-emerald-300 bg-emerald-50 text-emerald-700">
            Tipo nuevo
          </span>
        )}
        {edited && (
          <span className="badge badge-primary badge-outline badge-xs">
            Editado
          </span>
        )}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <span className={`badge badge-sm ${badgeCls}`}>{badgeText}</span>
          <button
            type="button"
            onClick={onEdit}
            className="btn btn-ghost btn-xs gap-1"
            aria-label={`Editar ${row.tour_type ?? "tour"}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>
          {row.leaderName ? `TL: ${row.leaderName}` : "TL sin indicar"}
          {newLeader && (
            <span className="badge badge-xs ml-1 border-emerald-300 bg-emerald-50 text-emerald-700">
              Guía nuevo
            </span>
          )}
        </span>
        <span>{row.phone ?? "sin teléfono"}</span>
        <span className="font-mono opacity-70">
          {row.service_id}
          {row.generated ? " (generado)" : ""}
        </span>
      </div>

      {detail && <p className="mt-1 text-xs text-warning">{detail}</p>}
    </div>
  );
}
