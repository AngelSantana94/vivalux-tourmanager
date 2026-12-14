import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { WhatsappConfirmResult } from "../../services/whatsappTours.types";
import { formatDay } from "../formatDay";

// Paso 3: resultado de la importación (tours creados, conflictos y estado del Sheet).
export default function ResultView({
  result,
}: {
  result: WhatsappConfirmResult;
}) {
  const sheet = result.sheet;

  return (
    <div className="p-2 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <CheckCircle2
          size={20}
          className={result.errors.length ? "text-warning" : "text-success"}
        />
        <span className="text-sm font-bold">
          {result.errors.length
            ? "Importación terminada con errores"
            : "Importación terminada"}
        </span>
      </div>

      <ul className="text-sm flex flex-col gap-1">
        <li>
          <strong>{result.inserted}</strong> tours creados
        </li>
        <li>
          <strong>{result.filled}</strong> tours completados
        </li>
        <li>
          <strong>{result.unchanged}</strong> sin cambios
        </li>
        {result.conflicts.length > 0 && (
          <li className="text-error">
            <strong>{result.conflicts.length}</strong> con conflicto (no se
            crearon)
          </li>
        )}
      </ul>

      {result.conflicts.map((c) => (
        <p key={c.index} className="text-xs text-error">
          {formatDay(c.date)} · {c.tour_type}: {c.note}
        </p>
      ))}

      {result.errors.length > 0 && (
        <div className="alert alert-error text-sm py-2.5 items-start">
          <AlertTriangle size={16} className="mt-0.5" />
          <ul className="list-disc pl-4">
            {result.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Estado del Sheet */}
      <div className="rounded-xl border border-base-content/10 px-3 py-2.5 text-sm">
        <span className="text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] block mb-1">
          Sheet de Visolume
        </span>
        {sheet?.error ? (
          <p className="text-warning">
            Los tours están en la app, pero no pude crear sus filas en el
            Sheet: {sheet.error}
          </p>
        ) : sheet?.skipped ? (
          <p className="opacity-70">
            No se tocó el Sheet
            {sheet.reason ? ` (${sheet.reason})` : ""}.
          </p>
        ) : (
          <>
            <p>
              <strong>{sheet?.created ?? 0}</strong> filas nuevas ·{" "}
              <strong>{sheet?.existed ?? 0}</strong> ya estaban
            </p>
            {(sheet?.failed ?? []).map((f) => (
              <p key={f.serviceId} className="text-xs text-warning mt-1">
                {f.serviceId}: {f.reason}
              </p>
            ))}
          </>
        )}
      </div>

      {result.warnings.map((w) => (
        <p key={w} className="text-xs text-warning">
          {w}
        </p>
      ))}
    </div>
  );
}
