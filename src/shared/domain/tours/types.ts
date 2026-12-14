// Tipos del dominio de tours. `tours` viene de dos orígenes:
//  · Agenda (importado del Sheet cada semana): service_id, start_time, tour_type,
//    city, pax, meeting_point, status, notes, guide_lead_id, backup_1_id, backup_2_id...
//  · Creado a mano en la webapp: usa las mismas columnas (tour_type hace de
//    título, start_time de hora).

export interface GuideRef {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}

// Puesto de guía dentro de un tour. Coincide con el nombre de la columna en
// `tours` y con `tour_assignments.slot`.
export type GuideSlot =
  | "guide_lead_id"
  | "backup_1_id"
  | "backup_2_id"
  | "backup_3_id";

// ─── CONFIRMACIÓN DE GUÍAS (tour_assignments) ────────────────────────────────
export type AssignmentStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "cancelled";

// Lo que la UI necesita saber de cada puesto: qué fila es, de qué guía y cómo está.
export interface SlotAssignment {
  id: string;
  guideId: string;
  status: AssignmentStatus;
}

// Fila tal como llega de `tour_assignments` (solo las columnas que se piden).
export interface AssignmentRow {
  id: string;
  tour_id: string;
  guide_id: string;
  slot: GuideSlot;
  status: AssignmentStatus;
}

export interface SupabaseTour {
  id: string;
  date: string;
  created_at: string;

  service_id: string | null;
  start_time: string | null;
  end_time: string | null;
  tour_type: string | null;
  city: string | null;
  language: string | null; // idioma del tour: "Español", "Inglés"… (tours.language)
  pax: number | null;
  meeting_point: string | null;
  status: string | null;
  notes: string | null;
  tour_leader_phone: string | null;
  tour_operator_id: string | null;
  provider_id: string | null;
  tour_leader_id: string | null;
  period: TourPeriod; // "AM" | "PM" | "NT" | "FULLDAY"
  arrival_time: string | null;
  board_order: number | null;
  sheet_source: string | null; // "brujas" | "bruselas" | null (null = Brujas)
  visita_o_tour: string | null;
  almuerzo: string | null;
  cena: string | null;
  transporte: string | null;
  contacto_transporte: string | null;
  sheet_extra: Record<string, unknown> | null;

  guide_lead_id: string | null;
  backup_1_id: string | null;
  backup_2_id: string | null;
  backup_3_id: string | null;

  // Se rellenan en fetchTours a partir de get_visible_guides (ya NO vienen de
  // un join en TOURS_SELECT). null si no hay guía asignada o si el usuario no
  // tiene permiso para verlo.
  guide_lead: GuideRef | null;
  backup_1: GuideRef | null;
  backup_2: GuideRef | null;
  backup_3: GuideRef | null;

  // Estado de confirmación por puesto. Se rellena en fetchTours a partir de
  // `tour_assignments` (ya NO viene de TOURS_SELECT). Un puesto sin entrada
  // = sin información (p. ej. tours pasados).
  assignments: Partial<Record<GuideSlot, SlotAssignment>>;

  // Viene del join a `tour_operators` (ver TOURS_SELECT). null si no hay operador asignado.
  tour_operator: { id: string; name: string } | null;

  // Viene del join a `providers` (ver TOURS_SELECT). null si no hay proveedor asignado.
  provider: {
    id: string;
    name: string;
    color: string | null;
    color_bruselas: string | null;
    gradient: string[] | null;
    gradient_bruselas: string[] | null;
  } | null;

  // Viene del join a `tour_leaders` (ver TOURS_SELECT). null si no hay tour leader asignado.
  tour_leader: { id: string; name: string; phone: string | null } | null;
}

export type TourEvent = SupabaseTour;

// Lo que devuelve TOURS_SELECT: la fila de `tours` sin los guías ni las
// asignaciones resueltos.
export type TourRow = Omit<
  SupabaseTour,
  "guide_lead" | "backup_1" | "backup_2" | "backup_3" | "assignments"
>;

// Evento del calendario (lo que pintan el tablero, la hoja del mes, etc.).
// Antes vivía en Calendars/CreateEventModal.tsx.
export interface CalendarEvent {
  id: string;
  tour: string;
  date: string;
  time: string;
  meta?: TourMeta;
}

// ─── META DEL EVENTO ─────────────────────────────────────────────────────────
// Lo que `adaptTours` (tourMapper.ts) pone en `CalendarEvent.meta`. Todas las
// claves son opcionales: hay sitios que construyen o mezclan un `meta` parcial
// (p. ej. `{ ...e.meta, boardOrder }`). Si `adaptTours` añade una clave, se
// añade aquí.
export type TourMeta = {
  source?: string;
  pax?: number;
  period?: TourPeriod;
  // Proveedor, operador y tour leader
  providerId?: string | null;
  providerName?: string | null;
  providerColorHex?: string | null;
  providerColorBruselas?: string | null;
  providerGradient?: string[] | null;
  providerGradientBruselas?: string[] | null;
  operatorId?: string | null;
  operatorName?: string | null;
  tourLeaderId?: string | null;
  tourLeaderName?: string | null;
  leaderPhone?: string | null;
  // Datos del tour
  serviceId?: string | null;
  noTime?: boolean; // true => "00:00" es un relleno, no un dato real
  endTime?: string | null;
  tourType?: string | null;
  city?: string | null;
  language?: string | null;
  meetingPoint?: string | null;
  arrivalTime?: string | null;
  status?: string | null;
  notes?: string | null;
  sheetSource?: string | null; // "brujas" | "bruselas" | null (null = Brujas)
  sheetExtra?: Record<string, unknown> | null;
  boardOrder?: number | null;
  // Solo agenda de Bruselas (null en los tours de Brujas)
  visitaOTour?: string | null;
  almuerzo?: string | null;
  cena?: string | null;
  transporte?: string | null;
  contactoTransporte?: string | null;
  // Guías asignados y su confirmación
  guideLead?: GuideRef | null;
  backup1?: GuideRef | null;
  backup2?: GuideRef | null;
  backup3?: GuideRef | null;
  tourGuides?: GuideRef[];
  assignments?: Partial<Record<GuideSlot, SlotAssignment>>;
};

// Las cuatro claves de `meta` donde van los guías, una por puesto.
export type SlotMetaKey = "guideLead" | "backup1" | "backup2" | "backup3";

// ─── FRANJA (AM / PM / NT / FULLDAY) ─────────────────────────────────────────
// NT = "No Time" / sin definir (sin hora en el Sheet). Sustituye al antiguo "SC".
// FULLDAY = día completo (ocupa AM y PM). El valor guardado en la BD es "FULLDAY".
export type TourPeriod = "AM" | "PM" | "NT" | "FULLDAY";
