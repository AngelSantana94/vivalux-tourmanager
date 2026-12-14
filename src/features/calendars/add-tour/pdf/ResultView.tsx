import { CheckCircle2 } from "lucide-react";
import type { PdfConfirmResult } from "../../services/pdfTours.types";
import { PX } from "./constants";

// Paso final: resumen de lo guardado, errores y estado del Sheet.
export default function ResultView({ result }: { result: PdfConfirmResult }) {
  return (
    <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
      <div className="flex items-center gap-2 text-success bg-success/10 rounded-2xl px-3 py-2 text-sm">
        <CheckCircle2 size={16} className="shrink-0" />
        <span>
          {result.inserted} nuevo
          {result.inserted !== 1 ? "s" : ""}
          {result.updated > 0 &&
            ` · ${result.updated} actualizado${
              result.updated !== 1 ? "s" : ""
            }`}
          {result.filled > 0 &&
            ` · ${result.filled} completado${result.filled !== 1 ? "s" : ""}`}
          {result.unchanged > 0 && ` · ${result.unchanged} sin cambios`}.
        </span>
      </div>

      {result.errors.length > 0 && (
        <div className="text-xs text-error bg-error/10 rounded-2xl px-3 py-2 space-y-1">
          <p className="font-semibold">Hubo errores al guardar:</p>
          {result.errors.map((e, i) => (
            <p key={i} className="break-words">
              {e}
            </p>
          ))}
        </div>
      )}

      {result.sheet.skipped ? (
        <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
          Los tours se guardaron, pero no se añadieron al Sheet
          (SHEET_CREATE_ROWS desactivado).
        </div>
      ) : !result.sheet.ok ? (
        <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2 space-y-1">
          <p>
            Los tours se guardaron, pero no se pudieron añadir todos al Sheet
            {result.sheet.error ? `: ${result.sheet.error}` : "."}
          </p>
          {result.sheet.failed.map((f) => (
            <p key={f.serviceId} className="font-mono break-all">
              {f.serviceId}: {f.reason}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-xs text-neutral-500">
          Añadidos al Sheet: {result.sheet.created} nuevos
          {result.sheet.existed > 0 && ` · ${result.sheet.existed} ya estaban`}.
        </p>
      )}

      {result.rejected.length > 0 && (
        <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
          {result.rejected.length} fila
          {result.rejected.length !== 1 ? "s" : ""} rechazada
          {result.rejected.length !== 1 ? "s" : ""} (no se subieron).
        </div>
      )}
    </div>
  );
}
