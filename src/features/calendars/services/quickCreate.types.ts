// Tipos del alta manual de tours.

// Agenda (Sheet) donde se anota un tour de Bespoke.
export type SheetChoice = "brujas" | "bruselas";

export type RefItem = {
  id: string;
  name: string;
};

export type TourLeaderItem = RefItem & {
  phone: string | null;
};

export type TourLink = {
  provider_id: string | null;
  tour_operator_id: string | null;
  tour_leader_id: string | null;
  tour_type: string | null;
};
