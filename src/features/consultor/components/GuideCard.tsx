import { useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import WhatsAppIcon from "../../../shared/ui/WhatsAppIcon";
import type { GuideInfo } from "../types";
import MiniCalendar from "./MiniCalendar";

// Tarjeta de guía: desplegable con idiomas, teléfono y su calendario.
export default function GuideCard({ guide }: { guide: GuideInfo }) {
  const [open, setOpen] = useState(false);
  const digits = guide.phone ? guide.phone.replace(/\D/g, "") : "";

  return (
    <div className="rounded-2xl border border-base-content/10 bg-base-100 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full text-left p-3 flex items-center gap-3 hover:bg-base-content/[0.03] transition-colors"
      >
        <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-primary text-primary-content font-bold text-sm">
          {guide.avatarUrl ? (
            <img
              src={guide.avatarUrl}
              alt={guide.name}
              className="w-full h-full object-cover"
            />
          ) : (
            guide.name.trim().charAt(0).toUpperCase()
          )}
        </div>

        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold truncate">{guide.name}</span>
            <span
              className={[
                "text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full shrink-0",
                guide.hasAccount
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700",
              ].join(" ")}
            >
              {guide.hasAccount ? "Registrado" : "Sin registrar"}
            </span>
          </div>
          {guide.email && (
            <span className="text-[11px] opacity-45 truncate mt-0.5">
              {guide.email}
            </span>
          )}
        </div>

        <ChevronDown
          size={16}
          className={[
            "shrink-0 opacity-40 transition-transform duration-200",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>

      {open && (
        <div className="px-3 pb-3 border-t border-base-content/8">
          <div className="flex items-center gap-2 py-2 text-xs flex-wrap">
            {guide.city && (
              <span className="flex items-center gap-1 opacity-60">
                <MapPin size={12} /> {guide.city}
              </span>
            )}
            {guide.languages.length > 0 && (
              <span className="opacity-60">
                Idiomas: {guide.languages.join(", ")}
              </span>
            )}
            {guide.phone && (
              <span className="inline-flex items-center gap-1.5">
                <span className="opacity-70">{guide.phone}</span>
                {digits && (
                  <a
                    href={`https://wa.me/${digits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`WhatsApp de ${guide.name}`}
                    className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center"
                  >
                    <WhatsAppIcon size={13} />
                  </a>
                )}
              </span>
            )}
          </div>
          <MiniCalendar guideId={guide.id} />
        </div>
      )}
    </div>
  );
}
