import { Pencil } from "lucide-react";
import { ACTION_BADGE } from "./constants";
import { fieldLabel } from "./helpers";
import type { ViewRow } from "./types";

// ─── FILA DE LA VISTA PREVIA ────────────────────────────────────────────────
export default function PreviewRow({
  row,
  edited,
  onEdit,
}: {
  row: ViewRow;
  edited: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];
  const dimmed = row.action === "unchanged";

  return (
    <div
      className={`px-2 sm:px-4 py-3 border-b border-base-content/8 last:border-none ${
        dimmed ? "opacity-55" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold">{row.tour_type}</span>
        {row.operator && (
          <span className="text-xs opacity-60">· {row.operator}</span>
        )}
        {row.period && (
          <span className="badge badge-outline badge-xs">{row.period}</span>
        )}
        {row.arrival && (
          <span className="text-xs opacity-60">{row.arrival}</span>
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
            aria-label={`Editar ${row.tour_type}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>{row.pax != null ? `${row.pax} pax` : "pax sin indicar"}</span>
        <span>
          {row.leader ? `TL: ${row.leader}` : "TL sin indicar"}
          {row.leader_phone && (
            <span className="opacity-70"> · {row.leader_phone}</span>
          )}
          {row.leader_matched && (
            <span className="badge badge-success badge-outline badge-xs ml-1">
              En BD
            </span>
          )}
        </span>
        <span className="font-mono opacity-70">
          {row.service_id}
          {row.generated && row.action === "insert" ? " (generado)" : ""}
        </span>
      </div>

      {row.notes && (
        <p className="mt-1 text-xs opacity-60 line-clamp-2" title={row.notes}>
          {row.notes}
        </p>
      )}

      {row.action === "fill" && row.fillFields.length > 0 && (
        <p className="mt-1 text-xs text-info">
          Ya existe: se completará {row.fillFields.map(fieldLabel).join(", ")}.
        </p>
      )}

      {row.differs.map((d) => (
        <p key={d.field} className="mt-1 text-xs text-warning">
          {d.field.endsWith("_id")
            ? `El ${fieldLabel(d.field)} del mensaje es distinto al de la app (no se cambia).`
            : `${fieldLabel(d.field)}: en la app ${String(d.db)} · en el mensaje ${String(
                d.whatsapp,
              )} (no se cambia).`}
        </p>
      ))}

      {row.note && <p className="mt-1 text-xs text-error">{row.note}</p>}

      {row.assumptions.length > 0 && (
        <p className="mt-1 text-xs opacity-50">
          Por defecto: {row.assumptions.join("; ")}.
        </p>
      )}
    </div>
  );
}
