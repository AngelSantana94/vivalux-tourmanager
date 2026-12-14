import { Pencil } from "lucide-react";
import type { PdfPreviewRow } from "../../services/pdfTours.types";
import { ACTION_BADGE, PX } from "./constants";
import { short } from "./helpers";

// ─── FILA DE LA VISTA PREVIA ────────────────────────────────────────────────
// Un día leído del documento: ciudad, tipo, franja, qué hará al guardar
// (nuevo / actualiza / completa / ya existe) y los cambios campo a campo.
export default function DayRow({
  row,
  edited,
  newLeader,
  onEdit,
}: {
  row: PdfPreviewRow;
  edited: boolean;
  newLeader: boolean;
  onEdit: () => void;
}) {
  const [badgeCls, badgeText] = ACTION_BADGE[row.action];
  const detail = [row.note, ...row.warnings].filter(Boolean).join(" · ");
  const hasBody =
    row.meeting_point ||
    row.notes ||
    row.almuerzo ||
    row.cena ||
    row.transporte;

  return (
    <div
      className={`${PX} sm:!px-4 py-3 border-b border-neutral-100 last:border-none ${
        row.action === "unchanged" ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-2 flex-wrap">
        <span className="text-sm font-bold">{row.city ?? "Sin ciudad"}</span>
        <span
          className={`text-xs ${row.tour_type ? "opacity-60" : "text-warning"}`}
        >
          · {row.tour_type ?? "Sin tipo"}
        </span>
        <span className="badge badge-outline badge-xs">{row.period}</span>
        {row.pax != null && (
          <span className="text-xs opacity-60">{row.pax} pax</span>
        )}
        {edited && (
          <span className="badge badge-primary badge-outline badge-xs">
            Editado
          </span>
        )}
        {newLeader && (
          <span className="badge badge-xs border-emerald-300 bg-emerald-50 text-emerald-700">
            Guía nuevo
          </span>
        )}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <span className={`badge badge-sm ${badgeCls}`}>{badgeText}</span>
          <button
            type="button"
            onClick={onEdit}
            className="btn btn-ghost btn-xs gap-1"
            aria-label={`Editar ${row.city ?? "día"}`}
          >
            <Pencil size={12} /> Editar
          </button>
        </div>
      </div>

      <div className="mt-1 text-xs opacity-70 font-mono break-all">
        {row.service_id}
        {row.generated ? " (generado)" : ""}
      </div>
      {row.visita_o_tour && (
        <p className="mt-1 text-xs font-semibold">{row.visita_o_tour}</p>
      )}

      {row.changes.length > 0 && (
        <ul className="mt-1.5 flex flex-col gap-0.5">
          {row.changes.map((c) => (
            <li key={c.field} className="text-xs">
              <span
                className={`font-bold ${
                  c.kind === "update" ? "text-warning" : "text-info"
                }`}
              >
                {c.kind === "update" ? "Cambia" : "Completa"} {c.label}
              </span>
              {c.kind === "update" && (
                <span className="opacity-60"> {short(c.from, 40)} →</span>
              )}{" "}
              <span>{short(c.to, 60)}</span>
            </li>
          ))}
        </ul>
      )}

      {hasBody && (
        <details className="mt-1.5">
          <summary className="text-xs text-primary cursor-pointer select-none">
            Ver encuentro, comidas e itinerario
          </summary>
          <div className="mt-1 rounded-xl bg-neutral-50 border border-neutral-100 p-2 text-xs whitespace-pre-wrap break-words">
            {[
              row.meeting_point,
              row.transporte ? `Transporte: ${row.transporte}` : null,
              row.almuerzo ? `Almuerzo: ${row.almuerzo}` : null,
              row.cena ? `Cena: ${row.cena}` : null,
              row.notes ? `\n${row.notes}` : null,
            ]
              .filter(Boolean)
              .join("\n")}
          </div>
        </details>
      )}

      {detail && <p className="mt-1 text-xs text-warning">{detail}</p>}
    </div>
  );
}
