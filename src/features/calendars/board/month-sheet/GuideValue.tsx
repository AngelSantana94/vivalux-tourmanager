import type {
  CalendarEvent,
  GuideRef,
  GuideSlot,
} from "../../../../shared/domain/tours";
import Dash from "./Dash";
import { metaOf, slotGuide } from "./helpers";

// ─── CELDA DE GUÍA (solo visual) ────────────────────────────────────────────
// Punto de color según la confirmación del guía + su nombre. Si el guía rechazó
// y el puesto sigue vacío, lo dice en rojo.
const ASSIGN_DOT: Record<string, string> = {
  accepted: "bg-emerald-500",
  pending: "bg-amber-400",
  rejected: "bg-rose-500",
};

export default function GuideValue({
  ev,
  slot,
  guidesById,
}: {
  ev: CalendarEvent;
  slot: GuideSlot;
  guidesById: Map<string, GuideRef>;
}) {
  const guide = slotGuide(ev, slot);
  const a = metaOf(ev).assignments?.[slot];

  if (!guide) {
    if (a?.status === "rejected") {
      const name = guidesById.get(a.guideId)?.name ?? "Guía";
      return (
        <span className="text-[11.5px] text-rose-600 truncate">
          ✕ {name} rechazó
        </span>
      );
    }
    return <Dash />;
  }

  return (
    <span className="flex items-center gap-1.5 min-w-0">
      <span
        className={`size-2 rounded-full shrink-0 ${ASSIGN_DOT[a?.status ?? ""] ?? "bg-base-content/20"}`}
        title={
          a?.status === "accepted"
            ? "Aceptado"
            : a?.status === "pending"
              ? "Pendiente de respuesta"
              : "Sin información"
        }
      />
      <span className="truncate">{guide.name}</span>
    </span>
  );
}
