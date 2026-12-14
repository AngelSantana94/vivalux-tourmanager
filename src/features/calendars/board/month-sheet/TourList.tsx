import type { CalendarEvent } from "../../../../shared/domain/tours";
import { fmtDate, metaOf } from "./helpers";

// Lista corta de los tours afectados ("Tour · fecha · ID"), para los avisos de
// duplicar y borrar. Enseña 6 y resume el resto.
export default function TourList({ events }: { events: CalendarEvent[] }) {
  const shown = events.slice(0, 6);
  return (
    <ul className="mt-3 rounded-lg border border-base-content/10 divide-y divide-base-content/10 text-[13px]">
      {shown.map((e) => (
        <li
          key={e.id}
          className="flex items-center justify-between gap-3 px-3 py-1.5"
        >
          <span className="truncate font-medium">{e.tour}</span>
          <span className="shrink-0 text-xs text-base-content/55 tabular-nums">
            {fmtDate(e.date, "")}
            {metaOf(e).serviceId ? ` · ${metaOf(e).serviceId}` : ""}
          </span>
        </li>
      ))}
      {events.length > shown.length && (
        <li className="px-3 py-1.5 text-xs text-base-content/55">
          y {events.length - shown.length} más…
        </li>
      )}
    </ul>
  );
}
