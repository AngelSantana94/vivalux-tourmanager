import { supabase } from "../../lib/supabaseClient";
import type { CalendarEvent } from "../CreateEventModal";

export { supabase };

// ─── TIPOS ────────────────────────────────────────────────────────────────────
// `tours` viene de dos orígenes:
//  · Agenda (importado del Sheet cada semana): service_id, start_time, tour_type,
//    city, pax, meeting_point, status, notes, guide_lead_id, backup_1_id, backup_2_id...
//  · Creado a mano en la webapp: por ahora usa las mismas columnas (tour_type
//    hace de título, start_time de hora). No hay columnas "OTA" separadas.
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
interface AssignmentRow {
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
  period: string; // "AM" | "PM" | "NT" | "FULLDAY";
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

export interface TourEvent extends SupabaseTour {}

// Lo que devuelve TOURS_SELECT: la fila de `tours` sin los guías ni las
// asignaciones resueltos.
type TourRow = Omit<
  SupabaseTour,
  "guide_lead" | "backup_1" | "backup_2" | "backup_3" | "assignments"
>;

// ─── PERÍODO (AM / PM / NT / FULLDAY) ─────────────────────────────────────────
// Muchos tours son privados y no traen hora exacta en el Sheet, así que el
// calendario se organiza por franja en vez de por horario fijo.
// NT = "No Time" / sin definir (sin hora en el Sheet). Sustituye al antiguo "SC".
// FULLDAY = día completo (ocupa AM y PM). El valor guardado en la BD es "FULLDAY".
// PROVISIONAL: la hora de corte (13:00) es un supuesto, falta confirmarla
// con la coordinadora. Cuando la tengas, solo hay que cambiar este número.
export type TourPeriod = "AM" | "PM" | "NT" | "FULLDAY";
const PM_CUTOFF_HOUR = 13;

// Opciones del selector de franja, en el orden en que se muestran.
export const TOUR_PERIODS: TourPeriod[] = ["AM", "PM", "NT", "FULLDAY"];

// Texto completo (selectores): "Fullday". El valor guardado es "FULLDAY".
export function periodLabel(p: TourPeriod): string {
  return p === "FULLDAY" ? "Fullday" : p;
}

// Texto corto para sitios estrechos (columna de franjas del tablero): "Full".
export function periodShortLabel(p: TourPeriod): string {
  return p === "FULLDAY" ? "Full" : p;
}

export function periodFromTime(startTime: string | null): TourPeriod {
  if (!startTime) return "NT";
  const hour = parseInt(startTime.slice(0, 2), 10);
  if (Number.isNaN(hour)) return "NT";
  return hour < PM_CUTOFF_HOUR ? "AM" : "PM";
}

// Normaliza cualquier valor que llegue de la BD (por si queda algún "SC" viejo).
export function normalizePeriod(p: string | null | undefined): TourPeriod {
  return p === "AM" || p === "PM" || p === "FULLDAY" ? p : "NT";
}

// Dos franjas chocan si son la misma, o si una es FULLDAY y la otra AM/PM.
// NT solo choca con NT.
export function periodsOverlap(a: TourPeriod, b: TourPeriod): boolean {
  return (
    a === b ||
    (a === "FULLDAY" && (b === "AM" || b === "PM")) ||
    (b === "FULLDAY" && (a === "AM" || a === "PM"))
  );
}

// Todas las franjas con las que choca `p` (incluida ella misma). Sirve para
// filtrar en consultas: .in("period", overlappingPeriods(p)).
export function overlappingPeriods(p: TourPeriod): TourPeriod[] {
  return TOUR_PERIODS.filter((q) => periodsOverlap(p, q));
}

// Desde esta fecha el sheet tiene las columnas oficiales (ciudad limpia).
// Ajusta el año al octubre correcto.
export const OFFICIAL_CITIES_FROM = "2026-10-01";

// Variantes que deben mostrarse siempre con el mismo nombre.
const CITY_ALIASES: Record<string, string> = {
  brujas: "Brugge",
  brugge: "Brugge",
  bruges: "Brugge",
  Brujas: "Brugge",
  Bruges: "Brugge",
};

export function normalizeCity(city: string | null | undefined): string | null {
  const raw = city?.trim();
  if (!raw) return null;
  const key = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return CITY_ALIASES[key] ?? raw;
}

// ─── VISOLUME: IDIOMA FIJO ─────────────────────────────────────────────────────
// Los tours de Visolume son siempre en español y de momento no se puede cambiar.
// La BD lo fuerza con un trigger (ver visolume_idioma.sql); esto es lo mismo en
// pantalla (mostrarlo por defecto y bloquear el selector).
// Mismas grafías que la edge function ("visolume" / "visolumen").
export const VISOLUME_LANGUAGE = "Español";

export function isVisolumeProvider(name: string | null | undefined): boolean {
  if (!name) return false;
  const k = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  return k === "visolume" || k === "visolumen";
}

// ─── TOUR SIN GUÍA ────────────────────────────────────────────────────────────
// Regla ÚNICA que usan el tablero (triángulo), la hoja del mes (chip "Sin guía")
// y, en la base de datos, el aviso de las 72 h (tours_needing_no_guide_alert):
//   · ningún guía en los 4 puestos (lead y back-ups),
//   · el tour no está Cancelado ni Finalizado (un estado vacío cuenta como activo),
//   · la fecha es de hoy en adelante.
// Ojo: "Confirmado" NO significa que haya guía; por eso no se mira el estado
// salvo para excluir cancelados y finalizados. Los guías salen de meta (los
// mismos objetos que pinta la ficha del tour), así que se actualiza al asignar.
export function isTourWithoutGuide(e: CalendarEvent): boolean {
  const m = (e.meta ?? {}) as Record<string, unknown>;
  const status = String(m.status ?? "Confirmado").trim();
  if (status === "Cancelado" || status === "Finalizado") return false;

  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD, hora local
  if (e.date.slice(0, 10) < today) return false;

  return !(m.guideLead || m.backup1 || m.backup2 || m.backup3);
}

// ─── ADAPTADOR: Supabase → CalendarEvent ──────────────────────────────────────
export function adaptTours(tours: TourEvent[]): CalendarEvent[] {
  return tours.map((t) => {
    const time = t.start_time ? t.start_time.slice(0, 5) : "00:00";

    const tourGuides = [t.guide_lead, t.backup_1, t.backup_2, t.backup_3]
      .filter((g): g is GuideRef => g !== null)
      .map((g) => ({ id: g.id, name: g.name, phone: g.phone, email: g.email }));

    return {
      id: t.id,
      tour: t.tour_type ?? "",
      date: t.date,
      time,
      meta: {
        source: "agenda",
        pax: t.pax ?? 0,
        period: normalizePeriod(t.period),
        operatorName: t.tour_operator?.name ?? null,
        // Para colorear las tarjetas por proveedor (solo 3): no depende de
        // ningún join, `provider_id` ya viene siempre en la fila de `tours`.
        providerId: t.provider_id ?? null,
        // Para mostrarlo como texto en EventBody ("Proveedor: X").
        providerName: t.provider?.name ?? null,
        // Color elegido en Directorio (providers.color). null = se usa el de siempre.
        providerColorHex: t.provider?.color ?? null,
        // Solo proveedores con dos colores (Bespoke): el de la agenda de Bruselas.
        providerColorBruselas: t.provider?.color_bruselas ?? null,
        // Degradados (2-3 colores) o null = sólido.
        providerGradient: t.provider?.gradient ?? null,
        providerGradientBruselas: t.provider?.gradient_bruselas ?? null,
        // Nombre del tour leader ("guía correo"); el teléfono sigue viniendo
        // aparte en tour_leader_phone (columna de texto directa en `tours`).
        tourLeaderName: t.tour_leader?.name ?? null,

        serviceId: t.service_id,
        noTime: t.start_time === null, // true => "00:00" es un relleno, no un dato real
        endTime: t.end_time ? t.end_time.slice(0, 5) : null,
        tourType: t.tour_type,
        city: normalizeCity(t.city),
        language: t.language?.trim() ||
          (isVisolumeProvider(t.provider?.name) ? VISOLUME_LANGUAGE : null),
        meetingPoint: t.meeting_point,
        arrivalTime: t.arrival_time ?? null,
        sheetSource: t.sheet_source ?? null,
        // Campos del Sheet de Bruselas (null en los tours de Brujas)
        visitaOTour: t.visita_o_tour ?? null,
        almuerzo: t.almuerzo ?? null,
        cena: t.cena ?? null,
        transporte: t.transporte ?? null,
        contactoTransporte: t.contacto_transporte ?? null,
        sheetExtra: t.sheet_extra ?? null,
        status: t.status,
        notes: t.notes,
        leaderPhone: t.tour_leader_phone,
        boardOrder: t.board_order ?? null,

        operatorId: t.tour_operator_id ?? null,
        tourLeaderId: t.tour_leader_id ?? null,

        // Guías asignados al tour (lead + back-ups), ya resueltos desde `guides`
        guideLead: t.guide_lead,
        backup1: t.backup_1,
        backup2: t.backup_2,
        backup3: t.backup_3,
        tourGuides,

        // Estado de confirmación de cada puesto (pending / accepted / rejected)
        assignments: t.assignments,
      },
    };
  });
}

// ─── DISPONIBILIDAD POR FRANJA (tour_type + hora) ──────────────────────────
// Ya no hay un "schedule" fijo: cada franja se identifica por tour_type +
// start_time. "open" = el tour de ese día tiene status distinto de
// "Cancelado"; "closed" = tiene status "Cancelado".
export interface TourSlot {
  id: string; // slotId(tourType, time)
  tourType: string;
  time: string | null; // "HH:MM" o null si el tour no tiene hora fija
  tour_operator: { id: string; name: string } | null;
}

export type SlotDayState = "open" | "closed";

export interface SlotAvailabilityMap {
  [dateISO: string]: {
    [slotId: string]: { state: SlotDayState; tourId: string };
  };
}

export function slotId(tourType: string, time: string | null): string {
  return `${tourType}__${time ?? "sin-hora"}`;
}

export async function fetchSlotAvailabilityMap(
  slots: TourSlot[],
  fromDate: string,
  toDate: string,
): Promise<SlotAvailabilityMap> {
  if (slots.length === 0) return {};

  const tourTypes = [...new Set(slots.map((s) => s.tourType))];

  const { data, error } = await supabase
    .from("tours")
    .select("id, date, tour_type, start_time, status")
    .in("tour_type", tourTypes)
    .gte("date", fromDate)
    .lte("date", toDate);

  if (error) {
    throw new Error(`Error obteniendo disponibilidad: ${error.message}`);
  }

  const slotByKey = new Set(slots.map((s) => s.id));
  const map: SlotAvailabilityMap = {};

  for (const row of data ?? []) {
    const time = row.start_time ? row.start_time.slice(0, 5) : null;
    const key = slotId(row.tour_type ?? "", time);
    if (!slotByKey.has(key)) continue; // no es una de las franjas del paso 1

    if (!map[row.date]) map[row.date] = {};
    map[row.date][key] = {
      state: row.status === "Cancelado" ? "closed" : "open",
      tourId: row.id,
    };
  }

  return map;
}

// ─── CERRAR / REABRIR TOURS EN BLOQUE ──────────────────────────────────────
// close = true  → status "Cancelado" (quitar disponibilidad)
// close = false → status "Confirmado" (reabrir)
export async function setToursStatusBulk(
  tourIds: string[],
  close: boolean,
): Promise<void> {
  if (tourIds.length === 0) return;
  const { error } = await supabase
    .from("tours")
    .update({ status: close ? "Cancelado" : "Confirmado" })
    .in("id", tourIds);
  if (error) {
    throw new Error(`Error actualizando disponibilidad: ${error.message}`);
  }
}

// ─── READ ─────────────────────────────────────────────────────────────────────
// Los alias apuntan a distintas tablas de referencia por columnas de FK
// (sintaxis de Supabase para joins simples a otras tablas en un solo select).
//
// OJO: los guías (lead / back-ups) YA NO se piden aquí con un join. Un join a
// `guides` pasa por el RLS de `guides`, y un guía solo puede leer su propia
// fila: los nombres de sus compañeros llegaban como null. Ahora se resuelven
// aparte con fetchVisibleGuides() (función de Postgres get_visible_guides).
const TOURS_SELECT = `
  *,
  tour_operator:tour_operators!tours_tour_operator_id_fkey ( id, name ),
  provider:providers!tours_provider_id_fkey ( id, name, color, color_bruselas, gradient, gradient_bruselas ),
  tour_leader:tour_leaders!tours_tour_leader_id_fkey ( id, name, phone )
`;

// Supabase devuelve máximo 1000 filas por petición: se pagina para no perder tours.
const PAGE_SIZE = 1000;

/**
 * Guías que el usuario actual puede ver: la coordinadora, todos; un guía, él
 * mismo y sus compañeros de tour. Indexados por id para resolver los puestos.
 */
export async function fetchVisibleGuides(): Promise<Map<string, GuideRef>> {
  const { data, error } = await supabase.rpc("get_visible_guides");
  if (error) throw new Error(`Error obteniendo guías: ${error.message}`);

  const byId = new Map<string, GuideRef>();
  for (const g of (data ?? []) as GuideRef[]) byId.set(g.id, g);
  return byId;
}

async function fetchTourRows(): Promise<TourRow[]> {
  const rows: TourRow[] = [];

  for (let from = 0;; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tours")
      .select(TOURS_SELECT)
      .order("date", { ascending: true })
      .order("id", { ascending: true }) // desempate estable para la paginación
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(`Error obteniendo tours: ${error.message}`);

    const page = (data as unknown as TourRow[]) ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  return rows;
}

// Asignaciones activas y rechazadas de tours de hoy en adelante, agrupadas por
// tour. La RLS de `tour_assignments` ya decide qué ve cada cuenta.
async function fetchTourAssignments(): Promise<Map<string, AssignmentRow[]>> {
  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD en hora local
  const byTour = new Map<string, AssignmentRow[]>();

  for (let from = 0;; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tour_assignments")
      .select("id, tour_id, guide_id, slot, status, tours!inner(date)")
      .in("status", ["pending", "accepted", "rejected"])
      .gte("tours.date", today)
      .order("assigned_at", { ascending: false })
      .order("id", { ascending: true }) // desempate estable para la paginación
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Error obteniendo asignaciones: ${error.message}`);
    }

    const page = (data as unknown as AssignmentRow[]) ?? [];
    for (const a of page) {
      const list = byTour.get(a.tour_id) ?? [];
      list.push(a);
      byTour.set(a.tour_id, list);
    }
    if (page.length < PAGE_SIZE) break;
  }

  return byTour;
}

// Por puesto: la asignación activa del guía que está ahora en tours.<slot>;
// si el puesto está vacío, el rechazo más reciente (para que la coordinadora
// vea que alguien dijo que no, y no que el guía desapareció sin más).
function pickAssignments(
  tour: TourRow,
  list: AssignmentRow[] | undefined,
): Partial<Record<GuideSlot, SlotAssignment>> {
  const out: Partial<Record<GuideSlot, SlotAssignment>> = {};

  for (const a of list ?? []) {
    const currentGuideId = tour[a.slot];
    const value: SlotAssignment = {
      id: a.id,
      guideId: a.guide_id,
      status: a.status,
    };

    if (a.status === "pending" || a.status === "accepted") {
      if (a.guide_id === currentGuideId) out[a.slot] = value;
    } else if (a.status === "rejected" && !currentGuideId && !out[a.slot]) {
      out[a.slot] = value;
    }
  }

  return out;
}

export async function fetchTours(): Promise<CalendarEvent[]> {
  const [rows, guideById, assignmentsByTour] = await Promise.all([
    fetchTourRows(),
    fetchVisibleGuides(),
    fetchTourAssignments(),
  ]);

  const resolve = (id: string | null): GuideRef | null =>
    id ? guideById.get(id) ?? null : null;

  const tours: TourEvent[] = rows.map((r) => ({
    ...r,
    guide_lead: resolve(r.guide_lead_id),
    backup_1: resolve(r.backup_1_id),
    backup_2: resolve(r.backup_2_id),
    backup_3: resolve(r.backup_3_id),
    assignments: pickAssignments(r, assignmentsByTour.get(r.id)),
  }));

  // El orden por hora se hace aquí porque a veces start_time es null (sin hora aún)
  return adaptTours(tours).sort((a, b) =>
    a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
  );
}

// ─── CONFIRMACIÓN DE ASIGNACIONES (guía acepta / rechaza) ────────────────────
// Las funciones de Postgres respond_tour_assignment y admin_confirm_assignment
// aún no están en database.types.ts, así que se llaman con este wrapper sin
// tipos para que TypeScript no se queje. Cuando regeneres los tipos, puedes
// sustituirlo por supabase.rpc(...) directamente.
type UntypedRpc = (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;

export async function fetchCurrentGuideId(): Promise<string | null> {
  const { data, error } = await rpc("current_guide_id");
  if (error) throw new Error(`Error obteniendo guía actual: ${error.message}`);
  return (data as string | null) ?? null;
}

// ¿La cuenta actual es coordinadora/admin? (función de Postgres is_admin)
export async function fetchIsAdmin(): Promise<boolean> {
  const { data, error } = await rpc("is_admin");
  if (error) throw new Error(`Error comprobando permisos: ${error.message}`);
  return data === true;
}

export async function respondToAssignment(
  assignmentId: string,
  accept: boolean,
): Promise<void> {
  const { error } = await rpc("respond_tour_assignment", {
    p_assignment_id: assignmentId,
    p_accept: accept,
  });
  if (error) throw new Error(error.message);
}

export async function adminConfirmAssignment(
  assignmentId: string,
): Promise<void> {
  const { error } = await rpc("admin_confirm_assignment", {
    p_assignment_id: assignmentId,
  });
  if (error) throw new Error(error.message);
}

// ─── CREATE TOUR ──────────────────────────────────────────────────────────────
export async function createTour(input: {
  tour_type: string;
  date: string;
  start_time?: string;
  city?: string;
  pax?: number;
  meeting_point?: string;
  notes?: string;
}): Promise<string> {
  const { data, error } = await supabase
    .from("tours")
    .insert({
      tour_type: input.tour_type,
      date: input.date,
      start_time: input.start_time ?? null,
      city: input.city ?? "Brugge",
      pax: input.pax ?? null,
      meeting_point: input.meeting_point ?? null,
      status: "Confirmado",
      notes: input.notes ?? null,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Error creando tour: ${error.message}`);
  return data.id;
}

// ─── UPDATE TOUR ──────────────────────────────────────────────────────────────
export async function updateTour(
  id: string,
  input: Partial<{
    tour_type: string;
    date: string;
    start_time: string;
    end_time: string;
    city: string;
    language: string | null;
    pax: number;
    meeting_point: string;
    status: string;
    notes: string;
    period: string;
    provider_id: string | null;
    tour_operator_id: string | null;
    tour_leader_id: string | null;
    tour_leader_phone: string | null;
    board_order: number | null;
    arrival_time: string | null;
    visita_o_tour: string | null;
    almuerzo: string | null;
    cena: string | null;
    transporte: string | null;
    contacto_transporte: string | null;
    service_id: string | null;
  }>,
): Promise<void> {
  const { error } = await supabase.from("tours").update(input).eq("id", id);
  if (error) throw new Error(`Error actualizando tour: ${error.message}`);
}

// ─── DELETE TOUR ──────────────────────────────────────────────────────────────
export async function deleteTour(id: string): Promise<void> {
  const { error } = await supabase.from("tours").delete().eq("id", id);
  if (error) throw new Error(`Error eliminando tour: ${error.message}`);
}

// Borra varios tours a la vez (hoja del mes). Comprueba cuántas filas se
// borraron de verdad: con RLS, un borrado sin permiso no da error, solo 0 filas.
export async function deleteTours(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { data, error } = await supabase
    .from("tours")
    .delete()
    .in("id", ids)
    .select("id");
  if (error) throw new Error(`Error eliminando tours: ${error.message}`);
  if ((data?.length ?? 0) < ids.length) {
    throw new Error(
      `Solo se borraron ${data?.length ?? 0} de ${ids.length} tours (¿permisos?)`,
    );
  }
}

// ─── DUPLICAR TOUR ────────────────────────────────────────────────────────────
// Copia TODA la fila (franja, proveedor, operador, pax, notas, campos de
// Bruselas…) salvo lo que no debe repetirse: id, created_at, los guías
// asignados (para no duplicar asignaciones) y el orden manual del tablero.
// El service_id nuevo es el original + "X1"; si ya existe, "X2", etc.
// Duplicar "ABCX1" también da "ABCX2": se parte siempre del ID base.
// Si el tour no tiene service_id, la copia tampoco.
const DUPLICATE_OMIT = [
  "id",
  "created_at",
  "updated_at",
  "guide_lead_id",
  "backup_1_id",
  "backup_2_id",
  "backup_3_id",
  "board_order",
];

export async function duplicateTour(
  id: string,
): Promise<{ id: string; serviceId: string | null }> {
  const { data: row, error: e1 } = await supabase
    .from("tours")
    .select("*")
    .eq("id", id)
    .single();
  if (e1 || !row) {
    throw new Error(`No se pudo leer el tour: ${e1?.message ?? "no existe"}`);
  }

  const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const k of DUPLICATE_OMIT) delete copy[k];

  const original = (row as { service_id?: string | null }).service_id ?? null;
  let newServiceId: string | null = null;

  if (original) {
    const base = original.replace(/X\d+$/i, "");
    const esc = base.replace(/[\\%_]/g, (c) => "\\" + c);
    const { data: taken, error: e2 } = await supabase
      .from("tours")
      .select("service_id")
      .like("service_id", esc + "X%");
    if (e2) throw new Error(`No se pudo calcular el ID: ${e2.message}`);

    const used = new Set(
      (taken ?? []).map((r) => String(r.service_id ?? "").toLowerCase()),
    );
    let n = 1;
    while (used.has(`${base}x${n}`.toLowerCase())) n++;
    newServiceId = `${base}X${n}`;
  }
  copy.service_id = newServiceId;

  const { data, error } = await supabase
    .from("tours")
    .insert(copy as never)
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`Error duplicando tour: ${error?.message ?? "sin datos"}`);
  }
  return { id: (data as { id: string }).id, serviceId: newServiceId };
}

// ─── ASIGNAR / DESASIGNAR GUÍA (lead o back-up) ───────────────────────────────
// `slot` en vez de una tabla intermedia: en este esquema cada tour tiene como
// máximo un lead y dos back-ups, guardados directo en columnas de `tours`.
// El trigger sync_tour_assignments crea / cancela la fila de `tour_assignments`
// dentro de la misma transacción.
export async function assignGuideToTour(
  tourId: string,
  guideId: string,
  slot: GuideSlot = "guide_lead_id",
): Promise<void> {
  const { error } = await supabase.from("tours").update({ [slot]: guideId }).eq(
    "id",
    tourId,
  );
  if (error) throw new Error(`Error asignando guía: ${error.message}`);
}

export async function removeGuideFromTour(
  tourId: string,
  slot: GuideSlot,
): Promise<void> {
  const { error } = await supabase.from("tours").update({ [slot]: null }).eq(
    "id",
    tourId,
  );
  if (error) throw new Error(`Error desasignando guía: ${error.message}`);
}

// ─── GUÍAS ASIGNABLES A UN TOUR ───────────────────────────────────────────────
// Un guía aparece en la lista SOLO si:
//   1) dio disponibilidad ese día por la webapp (sin datos = no aparece;
//      no hay "mostrar todos": la confirmación es únicamente por este canal), y
//   2) no choca con otro tour no cancelado del mismo día (ver regla abajo).
//
// REGLA DE CHOQUE (misma fecha, tours no cancelados):
//   AM + PM  → permitido
//   AM + AM  → NO
//   PM + PM  → NO
//   NT + NT  → NO
//   NT + AM/PM → no choca (por eso cada tour debería pasar a AM o PM cuanto antes)
//   FULLDAY + AM / PM / FULLDAY → NO (el día completo ocupa AM y PM)
//   FULLDAY + NT → no choca
//
// DISPONIBILIDAD para un tour FULLDAY: el guía tiene que cubrir el día entero
// (FULL, o AM y PM a la vez). Un bloqueo en AM, PM o FULL lo descarta.

export type GuideAvailabilityShift = "AM" | "PM" | "FULL";

// Si true, ser back-up en otro tour de la misma franja también bloquea al guía.
// Si Rocío quiere que solo cuente el lead, ponlo en false.
const BACKUPS_COUNT_AS_BUSY = true;

export async function fetchAvailableGuideIdsForDate(
  date: string,
  tourPeriod: TourPeriod,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("guide_availability")
    .select("guide_id, status, shift")
    .eq("date", date);

  if (error) {
    throw new Error(
      `Error obteniendo disponibilidad de guías: ${error.message}`,
    );
  }

  const availableShifts = new Map<string, Set<string>>();
  const blocked = new Set<string>();

  // ¿Esta fila de disponibilidad aplica a la franja del tour?
  //  · FULL aplica a cualquier franja.
  //  · NT (tour sin franja definida) acepta cualquier fila: la disponibilidad
  //    se guarda como día completo, así que basta con que el guía la haya dado.
  //  · AM solo aplica a tours AM; PM solo a tours PM.
  //  · FULLDAY: aplican las filas AM, PM y FULL (ver cobertura abajo).
  const applies = (shift: GuideAvailabilityShift): boolean =>
    shift === "FULL" ||
    tourPeriod === "NT" ||
    shift === tourPeriod ||
    (tourPeriod === "FULLDAY" && (shift === "AM" || shift === "PM"));

  for (const row of data ?? []) {
    const shift = row.shift as GuideAvailabilityShift;
    if (!applies(shift)) continue;

    if (row.status === "blocked") blocked.add(row.guide_id);
    else if (row.status === "available") {
      const s = availableShifts.get(row.guide_id) ?? new Set<string>();
      s.add(shift);
      availableShifts.set(row.guide_id, s);
    }
  }

  // Un tour FULLDAY exige cubrir el día entero: FULL, o AM y PM a la vez.
  const available = new Set<string>();
  for (const [id, shifts] of availableShifts) {
    if (
      tourPeriod !== "FULLDAY" ||
      shifts.has("FULL") ||
      (shifts.has("AM") && shifts.has("PM"))
    ) {
      available.add(id);
    }
  }

  // Un bloqueo explícito que aplique a la franja gana sobre cualquier "available".
  for (const id of blocked) available.delete(id);

  return available;
}

// Guías ocupados ese día en OTROS tours no cancelados que chocan con `tourPeriod`.
export async function fetchBusyGuideIdsForDate(
  date: string,
  tourPeriod: TourPeriod,
  excludeTourId?: string,
): Promise<Set<string>> {
  let query = supabase
    .from("tours")
    .select("id, period, guide_lead_id, backup_1_id, backup_2_id, backup_3_id")
    .eq("date", date)
    // .neq solo excluiría también los null; así se conservan los tours sin status.
    .or("status.is.null,status.neq.Cancelado");

  if (excludeTourId) query = query.neq("id", excludeTourId);

  const { data, error } = await query;

  if (error) {
    throw new Error(`Error obteniendo guías ocupados: ${error.message}`);
  }

  // Cast explícito: si los tipos generados de Supabase no conocen alguna
  // columna (period, guide_lead_id...), evita las líneas rojas de TypeScript.
  const rows = (data ?? []) as unknown as {
    id: string;
    period: string | null;
    guide_lead_id: string | null;
    backup_1_id: string | null;
    backup_2_id: string | null;
    backup_3_id: string | null;
  }[];

  const busy = new Set<string>();

  for (const row of rows) {
    // Choca si es la misma franja (AM-AM, PM-PM, NT-NT) o si uno de los dos
    // es FULLDAY y el otro AM / PM / FULLDAY.
    if (!periodsOverlap(normalizePeriod(row.period), tourPeriod)) continue;

    const ids = [row.guide_lead_id];
    if (BACKUPS_COUNT_AS_BUSY) {
      ids.push(row.backup_1_id, row.backup_2_id, row.backup_3_id);
    }

    for (const id of ids) if (id) busy.add(id);
  }

  return busy;
}

// Conjunto final de guías que se pueden asignar a este tour.
export async function fetchAssignableGuideIds(
  date: string,
  tourPeriod: TourPeriod,
  tourId?: string,
): Promise<Set<string>> {
  const [available, busy] = await Promise.all([
    fetchAvailableGuideIdsForDate(date, tourPeriod),
    fetchBusyGuideIdsForDate(date, tourPeriod, tourId),
  ]);

  for (const id of busy) available.delete(id);
  return available;
}

// ─── TOURS DESDE FOTO (Gemini + edge import-tour-photo) ──────────────────────
// TEMPORAL: Gemini se llama directo desde el front con la clave personal en
// VITE_GEMINI_API_KEY (entorno de desarrollo). Cuando la lectura pase a la
// edge, solo hay que reemplazar readToursFromImage por una llamada a ella.
const GEMINI_MODEL = "gemini-3.1-flash-lite";
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY as
  | string
  | undefined;
const PHOTO_FN = "import-tour-photo";

export type PhotoField =
  | "tour_type"
  | "service_id"
  | "guide"
  | "phone"
  | "date";
const PHOTO_FIELDS: PhotoField[] = [
  "tour_type",
  "service_id",
  "guide",
  "phone",
  "date",
];

// Lo que sale de la imagen, sin validar (la edge valida y completa).
export interface PhotoTour {
  tour_type: string | null;
  service_id: string | null;
  guide: string | null;
  phone: string | null;
  date: string | null; // YYYY-MM-DD
}

export interface PhotoUnknownColumn {
  position: number;
  description: string;
  sample_values: string[];
}

export interface PhotoReadResult {
  tours: PhotoTour[];
  cancelledCount: number;
  unknownColumns: PhotoUnknownColumn[];
  missingColumns: PhotoField[];
  columnOrder: string[];
}

export interface PhotoPreviewRow {
  index: number;
  tour_type: string | null;
  service_id: string;
  generated: boolean;
  leaderName: string | null;
  phone: string | null;
  date: string;
  operatorName: string | null;
  operatorSource: "id" | "type" | null;
  providerName: string;
  action: "insert" | "fill" | "unchanged";
  note: string | null;
  warnings: string[];
}

export interface PhotoRejectedRow {
  index: number;
  tour_type: string | null;
  service_id: string | null;
  guide: string | null;
  phone: string | null;
  date: string | null;
  reason: string;
}

export interface PhotoNewLeader {
  name: string;
  phone: string | null;
  rows: number[]; // posiciones en la lista enviada
  similar: string[]; // nombres existentes parecidos
}

export interface PhotoNewType {
  name: string;
  rows: number[];
}

export interface PhotoPreview {
  rows: PhotoPreviewRow[];
  rejected: PhotoRejectedRow[];
  newLeaders: PhotoNewLeader[];
  newTourTypes: PhotoNewType[];
  summary: {
    toInsert: number;
    toFill: number;
    unchanged: number;
    rejected: number;
    generatedIds: number;
    withoutOperator: number;
  };
}

export interface PhotoConfirmResult {
  inserted: number;
  filled: number;
  unchanged: number;
  generatedIds: number;
  rejected: PhotoRejectedRow[];
}

const PHOTO_PROMPT = `
Eres un extractor de datos de tablas de tours turísticos. Recibes una captura de una tabla, con o sin fila de cabecera.

COLUMNAS CONOCIDAS (identifícalas por su CONTENIDO, nunca por su posición; pueden venir en otro orden o faltar):
- tour_type: nombre del tour en texto, p. ej. "GRAN TOUR", "CORAZON 10", "3 MARAVILLAS II", "HOLA EUROPA B", "DIVINA".
- service_id: código con forma dígitos-guion-dígitos, p. ej. "12465-82", "12019-1700".
- guide: nombre de persona (guía / tour leader) o correo. Es texto con nombres propios, no un código ni un número.
- phone: teléfono de contacto, empieza con prefijo de país (p. ej. "34 624112912", "49 15773883684"). Puede venir vacío o como "-".
- date: fecha en formato día/mes/año (D/M/YYYY). Conviértela a YYYY-MM-DD.

REGLAS:
1. Devuelve UNA entrada por fila de datos, en el orden visual de la imagen. No omitas una fila porque le falten celdas: devuélvela con esos campos en null.
2. Si el texto de la fila está TACHADO (línea cruzando el texto) o la fila tiene fondo gris con texto tachado, pon cancelled=true. Si no, false. También para filas con "CXL" o "FUSIONADO" tachadas.
3. No inventes ni corrijas datos. Si un campo está vacío, es "-" o no existe esa columna, devuelve null.
4. column_order: lista, de izquierda a derecha, qué campo conocido hay en cada columna de la imagen. Si una columna no es ninguna de las conocidas, pon "unknown".
5. unknown_columns: por cada columna que NO corresponda a las conocidas, indica su posición (empezando en 1), una descripción corta de qué parece contener y hasta 3 valores de ejemplo. NO extraigas sus datos en las filas.
6. Ignora cabeceras repetidas, pies de página o ruido que no sea una fila de tour.
7. Una fila puede tener guide y phone vacíos (es normal). NUNCA copies en guide el tipo de tour, el ID, la fecha ni el teléfono.
`;

const PHOTO_SCHEMA = {
  type: "OBJECT",
  properties: {
    column_order: { type: "ARRAY", items: { type: "STRING" } },
    unknown_columns: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          position: { type: "INTEGER" },
          description: { type: "STRING" },
          sample_values: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["position", "description", "sample_values"],
      },
    },
    rows: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          tour_type: { type: "STRING", nullable: true },
          service_id: { type: "STRING", nullable: true },
          guide: { type: "STRING", nullable: true },
          phone: { type: "STRING", nullable: true },
          date: { type: "STRING", nullable: true },
          cancelled: { type: "BOOLEAN" },
        },
        required: ["cancelled"],
      },
    },
  },
  required: ["column_order", "unknown_columns", "rows"],
};

const photoStr = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v.trim() : null;

export async function readToursFromImage(
  dataUrl: string,
): Promise<PhotoReadResult> {
  if (!GEMINI_API_KEY) {
    throw new Error(
      "Falta VITE_GEMINI_API_KEY en el .env (y reiniciar el servidor de desarrollo).",
    );
  }

  const m = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!m) throw new Error("Imagen inválida");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: PHOTO_PROMPT },
            { inline_data: { mime_type: m[1], data: m[2] } },
          ],
        }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: PHOTO_SCHEMA,
        },
      }),
    },
  );

  if (!res.ok) {
    throw new Error(
      `Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  }

  const text = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini no devolvió contenido.");

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("La respuesta de Gemini no es JSON válido.");
  }

  const columnOrder: string[] = parsed.column_order ?? [];
  const tours: PhotoTour[] = [];
  let cancelledCount = 0;

  for (const row of parsed.rows ?? []) {
    if (row.cancelled) {
      cancelledCount++; // los tachados no se suben
      continue;
    }
    const tour: PhotoTour = {
      tour_type: photoStr(row.tour_type),
      service_id: photoStr(row.service_id),
      guide: photoStr(row.guide),
      phone: photoStr(row.phone),
      date: photoStr(row.date),
    };
    if (Object.values(tour).every((v) => v === null)) continue; // ruido
    tours.push(tour);
  }

  return {
    tours,
    cancelledCount,
    unknownColumns: parsed.unknown_columns ?? [],
    missingColumns: PHOTO_FIELDS.filter((f) => !columnOrder.includes(f)),
    columnOrder,
  };
}

// supabase-js solo dice "non-2xx"; el mensaje útil viaja en el cuerpo.
async function readError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const body = await ctx.json();
      if (body?.error) return String(body.error);
    } catch {
      // cuerpo no JSON
    }
  }
  return error instanceof Error ? error.message : "Error inesperado";
}

export async function previewPhotoTours(
  tours: PhotoTour[],
): Promise<PhotoPreview> {
  const { data, error } = await supabase.functions.invoke(PHOTO_FN, {
    body: { action: "preview", tours },
  });
  if (error) throw new Error(await readError(error));
  if (data?.error) throw new Error(data.error);
  return {
    rows: data.rows ?? [],
    rejected: data.rejected ?? [],
    newLeaders: data.newLeaders ?? [],
    newTourTypes: data.newTourTypes ?? [],
    summary: data.summary,
  };
}

export async function confirmPhotoTours(
  tours: PhotoTour[],
): Promise<PhotoConfirmResult> {
  const { data, error } = await supabase.functions.invoke(PHOTO_FN, {
    body: { action: "confirm", tours },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  if (data.errors?.length) throw new Error(data.errors.join(" | "));
  return {
    inserted: data.inserted,
    filled: data.filled,
    unchanged: data.unchanged,
    generatedIds: data.generatedIds,
    rejected: data.rejected ?? [],
  };
}

export async function addPhotoLeaders(
  leaders: { name: string; phone: string | null }[],
): Promise<void> {
  const { data, error } = await supabase.functions.invoke(PHOTO_FN, {
    body: { action: "add_leaders", leaders },
  });
  if (error) throw new Error(await readError(error));
  if (data?.error) throw new Error(data.error);
}

// ─── CREAR PROVEEDOR / OPERADOR / GUÍA CORREO (modal "Añadir tour") ───────────
// Las tablas providers, tour_operators y tour_leaders no tienen política de
// INSERT: se crean con RPC SECURITY DEFINER que comprueban is_admin() y
// duplicados/alias en el servidor. Todas devuelven el id creado.
export async function createProvider(name: string): Promise<string> {
  const { data, error } = await rpc("admin_add_provider", { p_name: name });
  if (error) throw new Error(error.message);
  return data as string;
}

// Color de un proveedor (Directorio → lápiz). null = volver al color por defecto.
// `agenda`: "brujas" (color principal) o "bruselas" (segundo color, solo para
// proveedores con dos colores). La tabla providers no tiene política de UPDATE:
// va por RPC (comprueba is_admin).
export async function setProviderColor(
  providerId: string,
  color: string | null,
  agenda: "brujas" | "bruselas" = "brujas",
  gradient: string[] | null = null,
): Promise<void> {
  const { error } = await rpc("admin_set_provider_color", {
    p_provider_id: providerId,
    p_color: color,
    p_agenda: agenda,
    p_gradient: gradient,
  });
  if (error) throw new Error(error.message);
}

// Colores guardados de todos los proveedores (para Directorio).
export interface ProviderColorRow {
  color: string | null;
  colorBruselas: string | null;
  gradient: string[] | null;
  gradientBruselas: string[] | null;
}

export async function fetchProviderColors(): Promise<
  Record<string, ProviderColorRow>
> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from("providers")
    .select("id, color, color_bruselas, gradient, gradient_bruselas");
  if (error) throw new Error(`Error obteniendo colores: ${error.message}`);
  const out: Record<string, ProviderColorRow> = {};
  for (const r of (data ?? []) as {
    id: string;
    color: string | null;
    color_bruselas: string | null;
    gradient: string[] | null;
    gradient_bruselas: string[] | null;
  }[]) {
    out[r.id] = {
      color: r.color,
      colorBruselas: r.color_bruselas,
      gradient: r.gradient,
      gradientBruselas: r.gradient_bruselas,
    };
  }
  return out;
}

// `providerId` vincula el operador nuevo a su proveedor.
export async function createOperator(
  name: string,
  providerId: string | null,
): Promise<string> {
  const { data, error } = await rpc("admin_add_operator", {
    p_name: name,
    p_provider_id: providerId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

// `operatorId` vincula el guía correo nuevo a su operador.
export async function createLeader(
  name: string,
  phone: string,
  operatorId: string | null,
): Promise<string> {
  const { data, error } = await rpc("admin_add_leader", {
    p_name: name,
    p_phone: phone,
    p_operator_id: operatorId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

// ─── RADIOS DEL TOUR (tour_radios) ────────────────────────────────────────────
// Un tour puede tener varias filas: una por guía que aporta radios.
// Sin tipos generados todavía: se usa el cliente sin genéricos.
export interface TourRadio {
  guideId: string;
  guideName: string;
  quantity: number;
}

export async function fetchTourRadios(tourId: string): Promise<TourRadio[]> {
  const db =
    supabase as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data, error } = await db
    .from("tour_radios")
    .select("guide_id, quantity, guides(name)")
    .eq("tour_id", tourId)
    .order("created_at", { ascending: true });
  if (error) {
    throw new Error(`No se pudieron cargar las radios: ${error.message}`);
  }

  return ((data ?? []) as unknown as {
    guide_id: string;
    quantity: number;
    guides: { name: string } | null;
  }[]).map((r) => ({
    guideId: r.guide_id,
    guideName: r.guides?.name ?? "—",
    quantity: r.quantity,
  }));
}

export async function saveTourRadios(
  tourId: string,
  items: { guideId: string; quantity: number }[],
): Promise<void> {
  const { error } = await rpc("admin_set_tour_radios", {
    p_tour_id: tourId,
    p_items: items.map((i) => ({ guide_id: i.guideId, quantity: i.quantity })),
  });
  if (error) throw new Error(error.message);
}
// ─── COMENTARIO INTERNO DEL GUÍA (tour_guide_comments) ───────────────────────
// Privado: lo ve su autor y la admin. La BD ya filtra (RLS): un guía solo
// recibe el suyo; la admin recibe el de todos.
export interface TourGuideComment {
  guideId: string;
  guideName: string;
  comment: string;
  updatedAt: string;
}

export async function fetchTourComments(
  tourId: string,
): Promise<TourGuideComment[]> {
  const { data, error } = await supabase
    .from("tour_guide_comments")
    .select("guide_id, comment, updated_at, guides(name)")
    .eq("tour_id", tourId)
    .order("created_at", { ascending: true });
  if (error) {
    throw new Error(`No se pudieron cargar los comentarios: ${error.message}`);
  }

  return ((data ?? []) as unknown as {
    guide_id: string;
    comment: string;
    updated_at: string;
    guides: { name: string } | null;
  }[]).map((r) => ({
    guideId: r.guide_id,
    guideName: r.guides?.name ?? "—",
    comment: r.comment,
    updatedAt: r.updated_at,
  }));
}

// Siempre se guarda a nombre del guía que llama (lo decide el servidor).
// Texto vacío = borrar el comentario.
export async function saveTourComment(
  tourId: string,
  comment: string,
): Promise<void> {
  const { error } = await rpc("set_tour_guide_comment", {
    p_tour_id: tourId,
    p_comment: comment,
  });
  if (error) throw new Error(error.message);
}

// ─── ORDEN DEL TABLERO ────────────────────────────────────────────────────────
// Prioridad de proveedores. Los nuevos que aparezcan van a la cola
// (entre ellos, por nombre).
const PROVIDER_PRIORITY = ["bespoke", "visolume", "vivalux"];

const normKey = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function providerRank(name: string | null): number {
  if (!name) return PROVIDER_PRIORITY.length + 1; // sin proveedor: lo último
  const i = PROVIDER_PRIORITY.indexOf(normKey(name));
  return i === -1 ? PROVIDER_PRIORITY.length : i;
}

// Actividad de cada operador = nº de tours no cancelados en todo lo cargado.
export function buildOperatorActivity(
  events: CalendarEvent[],
): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) {
    if (e.meta?.status === "Cancelado") continue;
    const id = e.meta?.operatorId as string | null | undefined;
    if (id) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return m;
}

// Comparador para tours de la MISMA fecha y franja.
// 1) orden manual (board_order) si existe; los que no lo tienen, después
// 2) proveedor: Bespoke > Visolume > Vivalux > resto
// 3) operador con más actividad primero (operadores agrupados)
// 4) hora y id como desempate estable
export function compareBoardTours(
  a: CalendarEvent,
  b: CalendarEvent,
  activity: Map<string, number>,
): number {
  const ao = a.meta?.boardOrder as number | null | undefined;
  const bo = b.meta?.boardOrder as number | null | undefined;
  if (ao != null && bo != null && ao !== bo) return ao - bo;
  if (ao != null && bo == null) return -1;
  if (ao == null && bo != null) return 1;

  const pa = (a.meta?.providerName as string | null) ?? null;
  const pb = (b.meta?.providerName as string | null) ?? null;
  const r = providerRank(pa) - providerRank(pb);
  if (r !== 0) return r;
  // proveedores "resto": agrupados por nombre
  if (providerRank(pa) === PROVIDER_PRIORITY.length) {
    const c = (pa ?? "").localeCompare(pb ?? "");
    if (c !== 0) return c;
  }

  const oa = (a.meta?.operatorId as string | null) ?? null;
  const ob = (b.meta?.operatorId as string | null) ?? null;
  const act = (id: string | null) => (id ? (activity.get(id) ?? 0) : -1);
  if (act(oa) !== act(ob)) return act(ob) - act(oa);

  const na = (a.meta?.operatorName as string | null) ?? "";
  const nb = (b.meta?.operatorName as string | null) ?? "";
  return (
    na.localeCompare(nb) ||
    (oa ?? "").localeCompare(ob ?? "") ||
    a.time.localeCompare(b.time) ||
    a.id.localeCompare(b.id)
  );
}

// Guarda el orden de una celda (fecha + franja): posición 0..n-1.
export async function saveBoardOrder(orderedIds: string[]): Promise<void> {
  const results = await Promise.all(
    orderedIds.map((id, i) =>
      supabase.from("tours").update({ board_order: i }).eq("id", id)
    ),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    throw new Error(`Error guardando el orden: ${failed.error.message}`);
  }
}