import { CheckCircle2 } from "lucide-react";
import type { DocumentConfirmSummary } from "../../services/documentTours.types";
import { PX } from "./constants";

// Paso final: resumen de lo guardado y avisos (operadores, Sheet).
export default function ResultView({
  summary,
}: {
  summary: DocumentConfirmSummary;
}) {
  return (
    <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
      <div className="flex items-center gap-2 text-success bg-success/10 rounded-2xl px-3 py-2 text-sm">
        <CheckCircle2 size={16} className="shrink-0" />
        <span>
          {summary.inserted} nuevo
          {summary.inserted !== 1 ? "s" : ""} guardado
          {summary.inserted !== 1 ? "s" : ""}
          {summary.filled > 0 &&
            ` · ${summary.filled} completado${summary.filled !== 1 ? "s" : ""}`}
          {summary.unchanged > 0 &&
            ` · ${summary.unchanged} ya existía${
              summary.unchanged !== 1 ? "n" : ""
            }`}
          .
        </span>
      </div>
      {summary.unmatchedOperators.length > 0 && (
        <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
          Operadores creados/sin resolver:{" "}
          {summary.unmatchedOperators.join(", ")}
        </div>
      )}
      {summary.warnings.map((w) => (
        <div
          key={w}
          className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2"
        >
          {w}
        </div>
      ))}
      {summary.sheetError && (
        <div className="text-xs text-warning bg-warning/10 rounded-2xl px-3 py-2">
          Los tours están en la app, pero no pude crear sus filas en el Sheet:{" "}
          {summary.sheetError}
        </div>
      )}
    </div>
  );
}
