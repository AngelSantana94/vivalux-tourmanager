import type { CalendarEvent } from "../../../shared/domain/tours";
import { formatMessage } from "../formatMessage";
import type { Agenda, GuideInfo, Message } from "../types";
import AssignCard from "./AssignCard";
import BillingCard from "./BillingCard";
import GuideCard from "./GuideCard";
import TourCard from "./TourCard";

interface Props {
  msg: Message;
  agenda: Agenda;
  eventsById: Map<string, CalendarEvent>;
  guidesById: Map<string, GuideInfo>;
  onChanged: () => void;
}

// Un mensaje de la conversación: la burbuja de texto y, debajo, las tarjetas
// que el modelo pidió (tours, guías, facturación, asignaciones).
export default function MessageBubble({
  msg,
  agenda,
  eventsById,
  guidesById,
  onChanged,
}: Props) {
  const cards = (msg.tourIds ?? [])
    .map((id) => eventsById.get(id))
    .filter((e): e is CalendarEvent => !!e);
  const guideCards = (msg.guideIds ?? [])
    .map((id) => guidesById.get(id))
    .filter((g): g is GuideInfo => !!g);

  return (
    <div
      className={`flex flex-col gap-2 w-full min-w-0 ${msg.role === "user" ? "items-end" : "items-start"}`}
    >
      {msg.content && (
        <div
          className={[
            "max-w-[85%] min-w-0 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
            msg.role === "user"
              ? "bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white rounded-br-sm"
              : "bg-base-200 text-base-content rounded-bl-sm",
          ].join(" ")}
        >
          {formatMessage(msg.content)}
        </div>
      )}

      {cards.length > 0 && (
        <div className="flex flex-col gap-2 w-full">
          {cards.map((e) => (
            <TourCard key={e.id} event={e} onChanged={onChanged} />
          ))}
        </div>
      )}

      {guideCards.length > 0 && (
        <div className="flex flex-col gap-2 w-full">
          {guideCards.map((g) => (
            <GuideCard key={g.id} guide={g} />
          ))}
        </div>
      )}

      {(msg.billings ?? []).map((b, i) => (
        <BillingCard
          key={`${msg.id}-bill-${i}`}
          request={b}
          guides={agenda.guides}
        />
      ))}

      {(msg.assigns ?? []).length > 0 && (
        <div className="flex flex-col gap-2 w-full">
          {msg.assigns!.map((a, i) => (
            <AssignCard
              key={`${msg.id}-assign-${i}`}
              proposal={a}
              agenda={agenda}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}
    </div>
  );
}
