import { toISODate } from "../../../shared/utils/date";

interface Props {
  cells: (Date | null)[];
  isNote: boolean;
  isAvailable: boolean;
  todayISO: string;
  selectedDates: Set<string>;
  noteOf: (iso: string) => string;
  onPickNoteDay: (iso: string) => void;
  onToggleDate: (iso: string) => void;
}

// Rejilla elástica: ideal 20rem, se encoge hasta 8rem si la pantalla es baja.
// 6 filas fijas para que el modal no "salte" entre meses de 5 y 6 semanas.
export default function PickerCalendarGrid({
  cells,
  isNote,
  isAvailable,
  todayISO,
  selectedDates,
  noteOf,
  onPickNoteDay,
  onToggleDate,
}: Props) {
  return (
    <div
      className="grid grid-cols-7 gap-1"
      style={{
        flex: "1 1 20rem",
        minHeight: "8rem",
        maxHeight: "24rem",
        gridTemplateRows: "repeat(6, minmax(0, 1fr))",
      }}
    >
      {cells.map((date, i) => {
        if (!date) return <span key={`e-${i}`} />;
        const iso = toISODate(date);
        const isPast = iso < todayISO;

        // En modo nota se puede escribir en cualquier día, también pasado.
        const clickable = isNote || !isPast;
        const isSelected = !isNote && selectedDates.has(iso);
        const hasNote = isNote && noteOf(iso) !== "";

        return (
          <button
            key={iso}
            type="button"
            disabled={!clickable}
            onClick={() => (isNote ? onPickNoteDay(iso) : onToggleDate(iso))}
            className={[
              "relative h-full min-h-0 w-full rounded-lg text-xs font-semibold flex items-center justify-center transition-colors",
              isSelected
                ? isAvailable
                  ? "bg-emerald-500 text-white"
                  : "bg-error text-white"
                : hasNote
                  ? "bg-sky-100 text-sky-900 hover:bg-sky-200"
                  : clickable
                    ? "hover:bg-base-200"
                    : "",
              isPast && !isNote ? "opacity-25 cursor-not-allowed" : "",
            ].join(" ")}
          >
            {date.getDate()}

            {hasNote && (
              <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-sky-500" />
            )}
          </button>
        );
      })}
    </div>
  );
}
