import { Pencil } from "lucide-react";
import type { PhotoRejectedRow } from "../../services/tourPhoto.types";
import { PX } from "./constants";

export default function RejectedRow({
  row,
  onEdit,
}: {
  row: PhotoRejectedRow;
  onEdit: () => void;
}) {
  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 bg-error/5`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold text-error">
          {row.tour_type ?? "—"}
        </span>
        <span className="badge badge-error badge-sm ml-auto">Rechazado</span>
        <button
          type="button"
          onClick={onEdit}
          className="btn btn-ghost btn-xs gap-1"
        >
          <Pencil size={12} /> Editar
        </button>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs opacity-70">
        <span>{row.guide ? `TL: ${row.guide}` : "TL sin indicar"}</span>
        <span>{row.phone ?? "sin teléfono"}</span>
        <span className="font-mono">{row.service_id ?? "sin ID"}</span>
        <span>{row.date ?? "sin fecha"}</span>
      </div>
      <p className="mt-1 text-xs text-error">{row.reason}</p>
    </div>
  );
}
