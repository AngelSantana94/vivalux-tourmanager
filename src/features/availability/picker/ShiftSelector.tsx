import { useTranslation } from "react-i18next";
import type { AvailabilityShift } from "../../../shared/domain/availability";

const SHIFTS = [
  { value: "AM", labelKey: "picker.shiftAM" },
  { value: "PM", labelKey: "picker.shiftPM" },
  { value: "FULL", labelKey: "picker.shiftFull" },
] as const;

interface Props {
  value: AvailabilityShift;
  onChange: (shift: AvailabilityShift) => void;
}

export default function ShiftSelector({
  value: selectedShift,
  onChange,
}: Props) {
  const { t } = useTranslation("availability");

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] font-bold uppercase tracking-wide text-gray-700">
        {t("picker.shiftLabel")}
      </span>

      <div className="grid grid-cols-3 gap-2">
        {SHIFTS.map(({ value, labelKey }) => {
          const active = selectedShift === value;
          const full = value === "FULL";
          return (
            <button
              key={value}
              type="button"
              onClick={() => onChange(value)}
              className={[
                "h-9 rounded-full border text-xs font-semibold transition-all",
                full
                  ? active
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                    : "bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                  : active
                    ? "bg-teal-500 text-white border-teal-500 shadow-sm"
                    : "bg-white text-teal-700 border-teal-300 hover:bg-teal-50",
              ].join(" ")}
            >
              {t(labelKey)}
            </button>
          );
        })}
      </div>

      <p className="text-[10px] text-center text-gray-400">
        {t("picker.shiftNote")}
      </p>
    </div>
  );
}
