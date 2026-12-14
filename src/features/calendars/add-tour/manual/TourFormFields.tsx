import BruselasFields from "./BruselasFields";
import LeaderFields from "./LeaderFields";
import PartyFields from "./PartyFields";
import PaxField from "./PaxField";
import PlaceFields from "./PlaceFields";
import ScheduleFields from "./ScheduleFields";
import ServiceFields from "./ServiceFields";
import type { AddTourForm } from "./useAddTourForm";

// Rejilla del formulario: el orden de los bloques es el orden en pantalla.
export default function TourFormFields({ state }: { state: AddTourForm }) {
  return (
    <div className="grid grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-2">
      <PartyFields state={state} />
      <ServiceFields state={state} />
      <PaxField state={state} />
      <ScheduleFields state={state} />
      <LeaderFields state={state} />
      <PlaceFields state={state} />
      {state.isBruselas && <BruselasFields state={state} />}
    </div>
  );
}
