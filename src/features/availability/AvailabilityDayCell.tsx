import { useTranslation } from "react-i18next";
import type { GuideAvailability } from "../../shared/domain/availability";

interface Props {
  date: Date;
  availability: GuideAvailability | undefined;
  isToday: boolean;
  hasNote: boolean;
}

export default function AvailabilityDayCell({
  date,
  availability,
  isToday,
  hasNote,
}: Props) {
  const { t } = useTranslation("availability");
  const status = availability?.status;
  const shift = availability?.shift;

  return (
    <div
      className={[
        "h-9 sm:h-11 rounded-xl text-xs font-medium flex flex-col items-center justify-center transition-all cursor-pointer relative",
        status === "available" && shift === "FULL"
          ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60 hover:bg-emerald-100"
          : "",

        status === "available" && shift !== "FULL"
          ? "bg-teal-50 text-teal-800 border border-teal-200/60 hover:bg-teal-100"
          : "",

        status === "blocked"
          ? "bg-rose-50 text-rose-800 border border-rose-200/60 hover:bg-rose-100"
          : "",

        !status
          ? "bg-gray-50/70 text-gray-700 hover:bg-gray-100/80 border border-transparent"
          : "",

        isToday ? "ring-1 ring-gray-400" : "",
      ].join(" ")}
    >
      <span className="leading-none">{date.getDate()}</span>

      {/* Punto azul: el día tiene nota (independiente del estado) */}
      {hasNote && (
        <span
          className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-sky-500"
          aria-label={t("notes.hasNote")}
        />
      )}

      {status === "available" && (
        <span
          className={[
            "text-[8px] font-semibold flex items-center gap-0.5 mt-0.5 scale-90",
            shift === "FULL" ? "text-emerald-700" : "text-teal-700",
          ].join(" ")}
        >
          <span
            className={[
              "w-1.5 h-1.5 rounded-full shrink-0",
              shift === "FULL" ? "bg-emerald-500" : "bg-teal-500",
            ].join(" ")}
          />

          <span className="hidden sm:inline">
            {shift === "AM"
              ? t("status.availableAM")
              : shift === "PM"
                ? t("status.availablePM")
                : t("status.available")}
          </span>
        </span>
      )}

      {status === "blocked" && (
        <span className="text-[8px] text-rose-700 font-semibold flex items-center gap-0.5 mt-0.5 scale-90">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
          <span className="hidden sm:inline">{t("status.blocked")}</span>
        </span>
      )}
    </div>
  );
}
