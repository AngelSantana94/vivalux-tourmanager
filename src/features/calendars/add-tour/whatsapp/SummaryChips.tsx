import type { WhatsappPreview } from "../../services/whatsappTours.types";

// ─── RESUMEN EN CHIPS ───────────────────────────────────────────────────────
export default function SummaryChips({ preview }: { preview: WhatsappPreview }) {
  const s = preview.summary;
  const chips: [string, number, string][] = [
    ["Nuevos", s.toInsert, "badge-success"],
    ["A completar", s.toFill, "badge-info"],
    ["Sin cambios", s.unchanged, "badge-ghost"],
    ["Conflictos", s.conflicts, "badge-error"],
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {chips
        .filter(([, n]) => n > 0)
        .map(([label, n, cls]) => (
          <span key={label} className={`badge ${cls} gap-1`}>
            <strong>{n}</strong> {label}
          </span>
        ))}
    </div>
  );
}
