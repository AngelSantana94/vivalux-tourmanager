import type { DocumentAgenda } from "../../services/documentTours.types";
import { AGENDAS } from "./constants";

// ─── SELECTOR DE AGENDA ─────────────────────────────────────────────────────
// A qué Sheet (Brujas o Bruselas) van los tours nuevos.
export default function AgendaPicker({
  value,
  onChange,
  disabled,
}: {
  value: DocumentAgenda;
  onChange: (a: DocumentAgenda) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-neutral-500 shrink-0">Agenda:</span>
      <div
        className="join flex-1 sm:flex-none"
        role="radiogroup"
        aria-label="Agenda de destino"
      >
        {AGENDAS.map((a) => (
          <button
            key={a.key}
            type="button"
            role="radio"
            aria-checked={value === a.key}
            disabled={disabled}
            onClick={() => onChange(a.key)}
            className={`join-item btn btn-sm flex-1 sm:flex-none sm:min-w-28 ${
              value === a.key ? "btn-primary" : "btn-outline"
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
