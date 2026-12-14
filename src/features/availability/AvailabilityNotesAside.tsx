import { useTranslation } from "react-i18next";
import { StickyNote } from "lucide-react";

// "2026-10-20" → { day: "20", month: "oct" } según el idioma
function splitNoteDate(iso: string, lang: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const month = new Intl.DateTimeFormat(lang, { month: "short" })
    .format(new Date(y, m - 1, d))
    .replace(".", "");
  return { day: String(d), month };
}

interface Props {
  noteList: [string, string][];
}

export default function AvailabilityNotesAside({ noteList }: Props) {
  const { t, i18n } = useTranslation("availability");
  const lang = i18n.language.slice(0, 2);

  return (
    <aside className="bg-white border-y sm:border border-gray-200/80 rounded-none sm:rounded-2xl px-3 py-3 sm:p-5 shadow-sm w-full">
      <div className="mb-3 flex items-center gap-2">
        <StickyNote size={16} className="text-sky-500" />
        <h2 className="text-sm font-bold text-gray-800 tracking-tight">
          {t("notes.title")}
        </h2>
        {noteList.length > 0 && (
          <span className="ml-auto rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
            {noteList.length}
          </span>
        )}
      </div>

      {noteList.length === 0 ? (
        <p className="py-4 text-center text-xs text-gray-400">
          {t("notes.empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-2 lg:max-h-[36rem] lg:overflow-y-auto">
          {noteList.map(([iso, text]) => {
            const { day, month } = splitNoteDate(iso, lang);
            return (
              <li
                key={iso}
                className="flex overflow-hidden rounded-xl border border-gray-200/80 bg-gray-50/60"
              >
                {/* Fecha: ~18 % de la tarjeta */}
                <div className="flex w-[18%] min-w-[3.5rem] shrink-0 flex-col items-center justify-center border-r border-gray-200/80 bg-sky-50/70 py-2">
                  <span className="text-xl font-black leading-none text-sky-800">
                    {day}
                  </span>
                  <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-700">
                    {month}
                  </span>
                </div>

                {/* Nota: el resto */}
                <p className="flex-1 whitespace-pre-wrap break-words px-3 py-2 text-sm leading-snug text-gray-700">
                  {text}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
