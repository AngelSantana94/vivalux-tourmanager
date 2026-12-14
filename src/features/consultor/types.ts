import type { CalendarEvent, GuideSlot } from "../../shared/domain/tours";

export type Role = "user" | "assistant" | "system";

export interface AssignProposal {
  tourId: string;
  guideIds: string[];
  slot?: GuideSlot;
}

// Bloque de facturación. Dos formas: un mes completo (`month`, como siempre)
// o un rango de fechas (`from`/`to`, lo crea la app tras una consulta <lookup>).
export interface BillingRequest {
  month?: string; // YYYY-MM
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  guideId?: string;
}

// Consulta que Mila pide a la app (la app la ejecuta con las reglas vigentes).
export interface LookupRequest {
  type: "billing" | "radios";
  guideId?: string;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  tourIds?: string[]; // tarjetas de tour
  guideIds?: string[]; // tarjetas de guía
  assigns?: AssignProposal[]; // propuestas de asignación (selector + confirmar)
  billings?: BillingRequest[]; // bloques de facturación
  error?: boolean; // los errores no se mandan al modelo
}

export interface GuideInfo {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  avatarUrl: string | null;
  hasAccount: boolean;
  languages: string[];
}

// fecha -> guideId -> disponibilidad marcada
export type AvailMap = Map<string, Map<string, { shift: string; status: string }>>;

export interface Agenda {
  events: CalendarEvent[];
  guides: GuideInfo[];
  avail: AvailMap;
}

export const EMPTY_AGENDA: Agenda = { events: [], guides: [], avail: new Map() };

export type GuideState = "free" | "busy" | "blocked" | "unmarked" | "inTour";

// Un turno de la conversación tal como lo espera la función `gemini-proxy`.
export type GeminiTurn = { role: "user" | "model"; parts: { text: string }[] };
