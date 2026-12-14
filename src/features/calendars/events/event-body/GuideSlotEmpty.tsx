import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import GuidePickerModal from "../GuidePickerModal";
import type { GuideFull } from "./types";

// Puesto libre: si fue rechazado, avisa de quién; si es el siguiente puesto
// libre y quien mira puede gestionar, botón "+ Añadir …" con aura que abre
// GuidePickerModal.
export default function GuideSlotEmpty({
  addLabel,
  showAdd,
  canManage,
  rejected,
  rejectedName,
  tourLanguage,
  guides,
  loading,
  saving,
  onAssign,
}: {
  addLabel: string;
  showAdd: boolean;
  canManage: boolean;
  rejected: boolean;
  rejectedName: string | null;
  tourLanguage: string | null;
  guides: GuideFull[];
  loading?: boolean;
  saving: boolean;
  onAssign: (guideId: string) => void;
}) {
  const { t } = useTranslation("eventBody");
  const [picking, setPicking] = useState(false);

  if (!rejected && !(canManage && showAdd)) return null;

  return (
    <div className="flex flex-col gap-2">
      {rejected && (
        <span className="px-1 text-[11px] font-semibold text-error">
          {t("guideRow.rejectedBy", {
            name: rejectedName ?? t("guideRow.aGuide"),
          })}
        </span>
      )}

      {canManage && showAdd && (
        <div className="relative group">
          {/* Aura */}
          <div
            aria-hidden
            className="absolute -inset-[3px] rounded-[1.25rem] opacity-60 blur-[9px] transition-all duration-300 group-hover:opacity-100 group-hover:-inset-[4px]"
            style={{
              background:
                "linear-gradient(100deg,#7DD3FC 0%,#93C5FD 28%,#C4B5FD 58%,#F0ABFC 82%,#F9A8D4 100%)",
            }}
          />
          <button
            onClick={() => setPicking(true)}
            disabled={saving}
            className="cursor-pointer disabled:cursor-not-allowed relative w-full min-h-[64px] flex items-center gap-3 rounded-2xl bg-white text-slate-800 shadow-sm ring-1 ring-black/5 px-4 py-3 text-left active:scale-[0.99] transition"
          >
            <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-slate-100 text-slate-600">
              <Plus size={19} strokeWidth={2.4} />
            </span>
            <span className="text-[15px] font-bold flex-1">{addLabel}</span>
          </button>
        </div>
      )}

      {picking && (
        <GuidePickerModal
          title={addLabel}
          guides={guides}
          tourLanguage={tourLanguage}
          loading={loading}
          onClose={() => setPicking(false)}
          onPick={(id) => {
            setPicking(false);
            onAssign(id);
          }}
        />
      )}
    </div>
  );
}
