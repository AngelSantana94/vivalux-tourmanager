import { Pencil } from "lucide-react";
import type { DocumentPlanRow } from "../../services/documentTours.types";
import { ACTION_BADGE, PX } from "./constants";
import { hhmm } from "./helpers";

// ─── TARJETA DE UN TOUR ─────────────────────────────────────────────────────
// Una fila leída del Excel en la vista previa: ID, operador, hora, pax, tour
// leader y qué hará al guardar (nuevo / completa / ya existe).
export default function TourCard({
  row,
  edited,
  newLeader,
  onEdit,
}: {
  row: DocumentPlanRow;
  edited: boolean;
  newLeader: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];

  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 last:border-none ${
        row.action === "unchanged" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold font-mono break-all">
          {row.service_id}
        </span>
        {row.generated && (
          <span className="text-[10px] opacity-50">(generado)</span>
        )}
        {row.operatorName ? (
          <span className="text-xs opacity-60">· {row.operatorName}</span>
        ) : (
          <span className="text-xs text-warning">· Sin operador</span>
        )}
        {row.start_time && (
          <span className="text-xs opacity-60">
            {hhmm(row.start_time)}
            {row.timePeriod !== "NT" ? ` ${row.timePeriod}` : ""}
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
            aria-label={`Editar ${row.service_id}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>{row.pax != null ? `${row.pax} pax` : "pax sin indicar"}</span>
        <span>
          {row.leaderName ? `TL: ${row.leaderName}` : "TL sin indicar"}
          {newLeader && (
            <span className="badge badge-xs ml-1 border-emerald-300 bg-emerald-50 text-emerald-700">
              Guía nuevo
            </span>
          )}
        </span>
        <span>{row.tour_leader_phone ?? "sin teléfono"}</span>
      </div>

      {row.note && <p className="mt-1 text-xs text-warning">{row.note}</p>}
    </div>
  );
}
