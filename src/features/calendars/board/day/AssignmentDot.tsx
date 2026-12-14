import { useTranslation } from "react-i18next";
import { Check, Clock } from "lucide-react";
import type { SlotAssignment } from "../../../../shared/domain/tours";

// Reloj amarillo = pendiente · palomita verde = confirmado. Solo icono.
export default function AssignmentDot({ status }: { status: SlotAssignment["status"] }) {
  const { t } = useTranslation("boardDay");
  if (status === "accepted") {
    return (
      <span
        title={t("guides.accepted", { defaultValue: "Confirmado" })}
        className="w-4 h-4 rounded-full bg-emerald-500 text-white ring-1 ring-white/80 flex items-center justify-center shrink-0"
      >
        <Check size={10} strokeWidth={3.5} />
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span
        title={t("guides.pending", { defaultValue: "Pendiente" })}
        className="w-4 h-4 rounded-full bg-amber-400 text-amber-950 ring-1 ring-white/80 flex items-center justify-center shrink-0"
      >
        <Clock size={10} strokeWidth={3} />
      </span>
    );
  }
  return null;
}
