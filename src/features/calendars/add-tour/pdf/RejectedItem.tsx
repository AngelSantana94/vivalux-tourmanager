import { Pencil } from "lucide-react";
import type { PdfRejectedRow } from "../../services/pdfTours.types";
import { PX } from "./constants";

// Un día que la edge rechaza (no se sube) y el motivo; se puede corregir.
export default function RejectedItem({
  row,
  onEdit,
}: {
  row: PdfRejectedRow;
  onEdit: () => void;
}) {
  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 bg-error/5`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold text-error">
          {row.city ?? row.service_id ?? "—"}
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
      <p className="mt-1 text-xs text-error">{row.reason}</p>
    </div>
  );
}
