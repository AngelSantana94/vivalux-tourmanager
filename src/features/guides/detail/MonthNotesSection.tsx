import { StickyNote } from "lucide-react";
import { parseDateString } from "./calendar.utils";
import { MESES, SURFACE } from "./constants";

// Lista de las notas del mes que se está viendo.
export default function MonthNotesSection({
  month,
  notes,
  onSelect,
}: {
  month: number;
  notes: [string, string][];
  onSelect: (dateISO: string) => void;
}) {
  return (
    <section
      className={`mx-3 rounded-3xl border border-base-content/10 shadow-sm md:mx-0 ${SURFACE}`}
    >
      <div className="flex items-center gap-2 border-b border-base-content/10 px-5 py-4">
        <StickyNote className="h-4 w-4 text-sky-500" />
        <h2 className="font-semibold">Notas de {MESES[month]}</h2>

        {notes.length > 0 && (
          <span className="ml-auto rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
            {notes.length}
          </span>
        )}
      </div>

      {notes.length === 0 ? (
        <p className="p-5 text-center text-xs text-base-content/40">
          Sin notas este mes.
        </p>
      ) : (
        <ul className="grid gap-2 p-4 md:grid-cols-2">
          {notes.map(([iso, text]) => {
            const d = parseDateString(iso);

            return (
              <li key={iso}>
                <button
                  type="button"
                  onClick={() => onSelect(iso)}
                  className="flex w-full overflow-hidden rounded-2xl border border-base-content/10 bg-base-200/30 text-left transition active:scale-[0.99] md:hover:border-sky-200"
                >
                  <div className="flex w-16 shrink-0 flex-col items-center justify-center border-r border-base-content/10 bg-sky-50/70 py-2">
                    <span className="text-xl font-black leading-none text-sky-800">
                      {d.getDate()}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold uppercase text-sky-700">
                      {MESES[d.getMonth()].slice(0, 3)}
                    </span>
                  </div>

                  <p className="flex-1 whitespace-pre-wrap break-words px-3 py-2 text-sm text-base-content/80">
                    {text}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
