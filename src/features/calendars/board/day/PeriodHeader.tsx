import { useTranslation } from "react-i18next";
import { PERIOD_META } from "./constants";
import type { Period } from "./types";

// ─── CABECERA DE FRANJA ─────────────────────────────────────────────────────
// Banda horizontal pegada arriba al hacer scroll (sticky): así, aunque el día
// tenga muchos tours, siempre se ve a qué franja pertenecen los que se tienen
// delante. Icono + nombre + descripción, contador a la derecha y una línea fina
// que la separa de los tours.
export default function PeriodHeader({ period, count }: { period: Period; count: number }) {
  const { t } = useTranslation("boardDay");
  const { icon: Icon, title, hint, tone } = PERIOD_META[period];

  return (
    <div className="sticky top-0 z-10 bg-base-100/95 backdrop-blur-sm [html[data-theme='light']_&]:bg-white/95">
      <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
        <span
          className={[
            "w-7 h-7 rounded-full flex items-center justify-center shrink-0",
            tone,
          ].join(" ")}
        >
          <Icon size={15} strokeWidth={2.4} />
        </span>

        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-[13px] font-extrabold uppercase tracking-wide">
            {t(`period.${period}.title`, { defaultValue: title })}
          </span>
          <span className="text-[11px] opacity-45 truncate">
            {t(`period.${period}.hint`, { defaultValue: hint })}
          </span>
        </div>

        <span className="ml-auto text-[11px] font-bold tabular-nums rounded-full bg-base-content/10 px-2 py-0.5 shrink-0">
          {count}
        </span>
      </div>

      <div className="h-px mx-3 bg-gradient-to-r from-base-content/20 via-base-content/10 to-transparent" />
    </div>
  );
}
