import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Sparkles,
  X,
  Minus,
  Maximize2,
  Minimize2,
  Send,
  Mic,
  MicOff,
  Loader2,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Truck,
  Building2,
  Tag,
  MapPin,
  Mail,
  StickyNote,
  Clock,
  Users,
  Pencil,
  Save,
  Check,
  UserPlus,
  History,
  Trash2,
} from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../login/AuthContext";
// ⚠️ 1) AJUSTA estos nombres/rutas a tu proyecto:
//    - `assignGuideToTour(tourId, guideId, slot)` es la misma función que usa EventPage.
//    - La ruta de Billing.adapter (carpeta) la he supuesto.
import {
  fetchTours,
  adminConfirmAssignment,
  assignGuideToTour,
  isTourWithoutGuide,
  type GuideSlot,
} from "../../Calendars/Services/Supabase.adapter";
import { fetchAvailabilityForRange } from "../../Availability/Services/Availability.adapter";
import type { GuideAvailability } from "../../Availability/Services/Availability.adapter";
import {
  fetchMonthTours,
  type BillingTour,
} from "../../Billing/Services/Billing.adapter";
import {
  buildMonthBilling,
  setOperatorRates,
  type MonthBilling,
} from "../../Billing/BillingRules";
// ⚠️ Nombre de archivo SUPUESTO: es el adapter que exporta fetchRateEntries()
//    (el que lee operator_rates). Cámbialo si se llama distinto.
import { fetchRateEntries } from "../../Billing/Services/BillingRates.adapter";
import {
  formatEuro,
  formatMonth,
  formatEntryDate,
} from "../../Billing/BillingBlocks";
import type { CalendarEvent } from "../../Calendars/CreateEventModal";
import { TourStatusBadge } from "../../Calendars/TourStatusBadge";
import spainFlag from "../../assets/lenguage-logos/spainFlag.png";
import type { Profile } from "../../login/AuthContext";
import {
  appendMessage,
  createConversation,
  deleteConversation,
  fetchAssistantExtras,
  listConversations,
  loadConversationMessages,
  type ConversationRow,
  type StoredMessage,
} from "../../Support/Services/Assistant.adapter";

// ⚠️ 2) AJUSTA LAS RUTAS de los imports de arriba si tu estructura es distinta.

// Ventana de días a incluir en el contexto.
const PAST_DAYS = 3;
const FUTURE_DAYS = 45;
const MAX_CARDS = 30;
const MAX_GUIDE_CARDS = 12;

// Consultas bajo demanda (<lookup>): límites para controlar coste y tamaño.
const MAX_LOOKUPS = 2;
const MAX_LOOKUP_MONTHS = 12;
const MAX_DETAIL_ROWS = 80;
const MAX_RADIO_ROWS = 150;

// ─── TIPOS ────────────────────────────────────────────────────────────────────
type Role = "user" | "assistant" | "system";

interface AssignProposal {
  tourId: string;
  guideIds: string[];
  slot?: GuideSlot;
}

// Bloque de facturación. Dos formas: un mes completo (`month`, como siempre)
// o un rango de fechas (`from`/`to`, lo crea la app tras una consulta <lookup>).
interface BillingRequest {
  month?: string; // YYYY-MM
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  guideId?: string;
}

// Consulta que Mila pide a la app (la app la ejecuta con las reglas vigentes).
interface LookupRequest {
  type: "billing" | "radios";
  guideId?: string;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
}

interface Message {
  id: string;
  role: Role;
  content: string;
  tourIds?: string[]; // tarjetas de tour
  guideIds?: string[]; // tarjetas de guía
  assigns?: AssignProposal[]; // propuestas de asignación (selector + confirmar)
  billings?: BillingRequest[]; // bloques de facturación
  error?: boolean; // los errores no se mandan al modelo
}

interface GuideInfo {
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
type AvailMap = Map<string, Map<string, { shift: string; status: string }>>;

interface Agenda {
  events: CalendarEvent[];
  guides: GuideInfo[];
  avail: AvailMap;
}

const EMPTY_AGENDA: Agenda = { events: [], guides: [], avail: new Map() };

// ─── HISTORIAL (guardado en Supabase, por usuaria; ver assistant_conversations) ─
// Solo se mandan al modelo los últimos mensajes para no inflar el coste.
const MODEL_HISTORY_LIMIT = 24;

function fromStored(m: StoredMessage): Message {
  const p = (m.payload ?? {}) as Partial<Message>;
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    tourIds: p.tourIds,
    guideIds: p.guideIds,
    assigns: p.assigns,
    billings: p.billings,
    error: m.is_error || undefined,
  };
}

function toPayload(m: Pick<Message, "tourIds" | "guideIds" | "assigns" | "billings">) {
  const out: Record<string, unknown> = {};
  if (m.tourIds) out.tourIds = m.tourIds;
  if (m.guideIds) out.guideIds = m.guideIds;
  if (m.assigns) out.assigns = m.assigns;
  if (m.billings) out.billings = m.billings;
  return out;
}

function relDay(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  return same
    ? d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

// ─── FECHAS ───────────────────────────────────────────────────────────────────
function pad(n: number) {
  return String(n).padStart(2, "0");
}
function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function dayOf(e: CalendarEvent): string {
  return String(e.date).slice(0, 10);
}
function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

// Semana en curso (de hoy al domingo) y la siguiente (lunes a domingo).
function weekInfo() {
  const now = new Date();
  const dow = (now.getDay() + 6) % 7; // lunes = 0
  const sunday = new Date(now);
  sunday.setDate(now.getDate() + (6 - dow));
  const nextMon = new Date(sunday);
  nextMon.setDate(sunday.getDate() + 1);
  const nextSun = new Date(nextMon);
  nextSun.setDate(nextMon.getDate() + 6);
  return {
    thisWeek: { from: toISODate(now), to: toISODate(sunday) },
    nextWeek: { from: toISODate(nextMon), to: toISODate(nextSun) },
  };
}

// Rango de un bloque de facturación (mes completo o fechas).
function billingRange(r: BillingRequest): { from: string; to: string } {
  if (r.from && r.to) return { from: r.from, to: r.to };
  const month = r.month ?? monthKey(new Date());
  const [y, m] = month.split("-").map(Number);
  return {
    from: `${month}-01`,
    to: `${month}-${pad(new Date(y, m, 0).getDate())}`,
  };
}

function periodTitle(from: string, to: string): string {
  const month = from.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const last = `${month}-${pad(new Date(y, m, 0).getDate())}`;
  if (from === `${month}-01` && to === last) return formatMonth(month);
  return `${longDate(from)} – ${longDate(to)}`;
}

// ─── COLOR POR PROVEEDOR (mismo que BoardDay / BoardWeek — mantener sincronizado)
const PROVIDER_COLORS: Record<string, string> = {
  "be3caa85-f4f2-4d3f-b089-bc4de92dbea4": "#4F46E5",
  "4b751fd2-9c8a-483c-9eaf-db9d6d60549b": "#EAB308", // Visolume
  "f10434fa-147d-4a4f-9b19-1aff4cddc2bc": "#A78BFA",
};
const NO_PROVIDER_COLOR = "#6B7280";
const FALLBACK_PALETTE = [
  "#0EA5E9",
  "#059669",
  "#D97706",
  "#DB2777",
  "#7C3AED",
  "#DC2626",
  "#0D9488",
];
function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
function cardColor(providerId: string | null | undefined): string {
  if (!providerId) return NO_PROVIDER_COLOR;
  return (
    PROVIDER_COLORS[providerId] ??
    FALLBACK_PALETTE[hashString(providerId) % FALLBACK_PALETTE.length]
  );
}

// ─── PUESTOS DE GUÍA ──────────────────────────────────────────────────────────
const SLOTS: {
  key: GuideSlot;
  label: string;
  metaKey: "guideLead" | "backup1" | "backup2" | "backup3";
}[] = [
  { key: "guide_lead_id", label: "Titular", metaKey: "guideLead" },
  { key: "backup_1_id", label: "Back-up 1", metaKey: "backup1" },
  { key: "backup_2_id", label: "Back-up 2", metaKey: "backup2" },
  { key: "backup_3_id", label: "Back-up 3", metaKey: "backup3" },
];

function slotGuide(
  event: CalendarEvent,
  metaKey: (typeof SLOTS)[number]["metaKey"],
): { id: string; name: string } | null {
  const g = (event.meta as Record<string, any> | undefined)?.[metaKey];
  return g?.id ? { id: g.id, name: g.name ?? "" } : null;
}

function guidesInEvent(event: CalendarEvent): Set<string> {
  const ids = new Set<string>();
  for (const s of SLOTS) {
    const g = slotGuide(event, s.metaKey);
    if (g) ids.add(g.id);
  }
  return ids;
}

function eventPeriod(event: CalendarEvent): string {
  return ((event.meta as any)?.period as string | undefined) ?? "NT";
}

function isFinalized(event: CalendarEvent): boolean {
  return (event.meta as any)?.status === "Finalizado";
}

// Guías ya ocupados en OTROS tours de la misma fecha y franja (igual que EventBody).
function busyGuideIds(
  events: CalendarEvent[],
  day: string,
  period: string,
  excludeId?: string,
): Set<string> {
  const ids = new Set<string>();
  for (const e of events) {
    if (e.id === excludeId) continue;
    if (dayOf(e) !== day || eventPeriod(e) !== period) continue;
    if ((e.meta as any)?.status === "Cancelado") continue;
    guidesInEvent(e).forEach((id) => ids.add(id));
  }
  return ids;
}

function marksAvailableFor(
  mark: { shift: string; status: string } | undefined,
  period: string,
): boolean {
  if (!mark || mark.status === "blocked") return false;
  if (period === "NT" || mark.shift === "FULL") return true;
  return mark.shift === period;
}

type GuideState = "free" | "busy" | "blocked" | "unmarked" | "inTour";

const GUIDE_STATE_LABEL: Record<GuideState, string> = {
  free: "disponible",
  busy: "ya asignado en esa franja",
  blocked: "bloqueado",
  unmarked: "sin disponibilidad marcada",
  inTour: "ya está en este tour",
};

function guideStateFor(
  agenda: Agenda,
  guideId: string,
  event: CalendarEvent,
): GuideState {
  if (guidesInEvent(event).has(guideId)) return "inTour";
  const day = dayOf(event);
  const period = eventPeriod(event);
  const mark = agenda.avail.get(day)?.get(guideId);
  if (mark?.status === "blocked") return "blocked";
  if (!marksAvailableFor(mark, period)) return "unmarked";
  if (busyGuideIds(agenda.events, day, period, event.id).has(guideId))
    return "busy";
  return "free";
}

// ─── FACTURACIÓN: DATOS ───────────────────────────────────────────────────────
// Las tarifas viven en un almacén global (BillingRules) que normalmente rellena
// BillingView. Mila no puede depender de que esa vista se haya abierto antes:
// sin tarifas todo saldría a 0 € ("Sin tarifa"). Se recargan con una caché corta
// porque se pueden editar en Directorio → Operadores → Tarifas.
const RATES_TTL_MS = 60_000;
let ratesLoad: { at: number; promise: Promise<void> } | null = null;
function ensureRates(): Promise<void> {
  if (ratesLoad && Date.now() - ratesLoad.at < RATES_TTL_MS) {
    return ratesLoad.promise;
  }
  const promise = fetchRateEntries()
    .then((entries) => setOperatorRates(entries))
    .catch((err) => {
      ratesLoad = null;
      throw err;
    });
  ratesLoad = { at: Date.now(), promise };
  return promise;
}

// Caché corta por mes para no repetir la consulta cada vez que se repinta.
const BILLING_TTL_MS = 60_000;
const billingCache = new Map<
  string,
  { at: number; promise: Promise<BillingTour[]> }
>();
function loadMonthCached(month: string): Promise<BillingTour[]> {
  const hit = billingCache.get(month);
  if (hit && Date.now() - hit.at < BILLING_TTL_MS) return hit.promise;
  const promise = fetchMonthTours(month).catch((err) => {
    billingCache.delete(month);
    throw err;
  });
  billingCache.set(month, { at: Date.now(), promise });
  return promise;
}

function monthsBetween(from: string, to: string): string[] {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  const out: string[] = [];
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${pad(m)}`);
    if (out.length > MAX_LOOKUP_MONTHS) {
      throw new Error(`El periodo no puede superar ${MAX_LOOKUP_MONTHS} meses.`);
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

// Facturación de un rango, con EXACTAMENTE el mismo cálculo que la vista de
// Facturación (buildMonthBilling): titular y back-ups cobran, una sola vez por
// guía, día y franja. Solo tours realizados (regla de fetchMonthTours).
async function loadBillingRange(from: string, to: string): Promise<MonthBilling> {
  const months = monthsBetween(from, to);
  await ensureRates();
  const lists = await Promise.all(months.map(loadMonthCached));
  const tours = lists.flat().filter((t) => t.date >= from && t.date <= to);
  return buildMonthBilling(tours);
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function summarizeBilling(
  month: string,
  tours: BillingTour[],
  nameOf: Map<string, string>,
) {
  const mb = buildMonthBilling(tours);
  const porGuia: Record<string, { tours: number; pago_guia_eur: number }> = {};
  const porProveedor: Record<
    string,
    { tours: number; pago_proveedor_eur: number }
  > = {};
  const tot = { facturado: 0, guias: 0, coordinacion: 0 };
  let sinTarifa = 0;

  for (const t of mb.tours) {
    const b = mb.bills.get(t.id);
    if (!b) continue;
    const p = t.providerName ?? "Sin proveedor";
    porProveedor[p] ??= { tours: 0, pago_proveedor_eur: 0 };
    porProveedor[p].tours += 1;
    porProveedor[p].pago_proveedor_eur += b.total;
    tot.facturado += b.total;
    tot.guias += b.guide;
    tot.coordinacion += b.commission ?? 0;
    if (!b.rated) sinTarifa += 1;
  }

  for (const l of mb.lines) {
    if (!l.counted) continue;
    const g = nameOf.get(l.guideId) ?? "guía desconocido";
    porGuia[g] ??= { tours: 0, pago_guia_eur: 0 };
    porGuia[g].tours += 1;
    porGuia[g].pago_guia_eur += l.fin.guide;
  }

  for (const v of Object.values(porGuia)) v.pago_guia_eur = r2(v.pago_guia_eur);
  for (const v of Object.values(porProveedor)) {
    v.pago_proveedor_eur = r2(v.pago_proveedor_eur);
  }

  return {
    mes: month,
    tours_realizados: mb.tours.length,
    tours_sin_tarifa: sinTarifa,
    totales_eur: {
      facturado: r2(tot.facturado),
      pago_a_guias: r2(tot.guias),
      pago_a_proveedores: r2(tot.facturado),
      coordinacion: r2(tot.coordinacion),
    },
    por_guia: porGuia,
    por_proveedor: porProveedor,
  };
}

// ─── CONTEXTO ─────────────────────────────────────────────────────────────────
async function fetchAllAvailability(
  startISO: string,
  endISO: string,
): Promise<
  { guide_id: string; date: string; shift: string; status: string }[]
> {
  const PAGE = 1000;
  const rows: {
    guide_id: string;
    date: string;
    shift: string;
    status: string;
  }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("guide_availability")
      .select("guide_id, date, shift, status")
      .gte("date", startISO)
      .lte("date", endISO)
      .order("date", { ascending: true })
      .order("guide_id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

// Idiomas: se normalizan mayúsculas ("portugués" y "Portugués" son lo mismo).
function normLangs(raw: string[] | null | undefined): string[] {
  const out = new Set<string>();
  for (const l of raw ?? []) {
    const s = String(l).trim();
    if (s) out.add(s.charAt(0).toUpperCase() + s.slice(1).toLowerCase());
  }
  return [...out];
}

async function fetchGuides(): Promise<GuideInfo[]> {
  const { data, error } = await supabase
    .from("guides")
    .select("id, name, email, phone, city, user_id, languages")
    .order("name");
  if (error) throw error;
  const rows = data ?? [];

  const userIds = rows.map((g) => g.user_id).filter((x): x is string => !!x);
  const avatars = new Map<string, string | null>();
  if (userIds.length) {
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, avatar_url")
      .in("id", userIds);
    (profs ?? []).forEach((p) => avatars.set(p.id, p.avatar_url));
  }

  return rows.map((g) => ({
    id: g.id,
    name: g.name,
    email: g.email,
    phone: g.phone,
    city: g.city,
    avatarUrl: g.user_id ? (avatars.get(g.user_id) ?? null) : null,
    hasAccount: !!g.user_id,
    languages: normLangs(g.languages),
  }));
}

async function loadContext(): Promise<{ json: string; agenda: Agenda }> {
  const start = new Date();
  start.setDate(start.getDate() - PAST_DAYS);
  const end = new Date();
  end.setDate(end.getDate() + FUTURE_DAYS);
  const startISO = toISODate(start);
  const endISO = toISODate(end);

  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const curMonth = monthKey(now);
  const prevMonth = monthKey(prev);

  const [toursR, guidesR, availR, billCurR, billPrevR, ratesR] =
    await Promise.allSettled([
      fetchTours(),
      fetchGuides(),
      fetchAllAvailability(startISO, endISO),
      loadMonthCached(curMonth),
      loadMonthCached(prevMonth),
      ensureRates(),
    ]);

  const events =
    toursR.status === "fulfilled"
      ? toursR.value.filter((e) => {
          const d = dayOf(e);
          return d >= startISO && d <= endISO;
        })
      : [];
  const guides = guidesR.status === "fulfilled" ? guidesR.value : [];
  const availRows = availR.status === "fulfilled" ? availR.value : [];

  const avail: AvailMap = new Map();
  for (const r of availRows) {
    const day = String(r.date).slice(0, 10);
    if (!avail.has(day)) avail.set(day, new Map());
    avail.get(day)!.set(r.guide_id, { shift: r.shift, status: r.status });
  }
  const agenda: Agenda = { events, guides, avail };

  // Disponibilidad ya calculada en código (el modelo no debe restar a mano).
  const nameOf = new Map(guides.map((g) => [g.id, g.name]));
  const disponibilidad: Record<
    string,
    { AM: string[]; PM: string[]; bloqueados: string[] }
  > = {};
  for (const [day, marks] of avail) {
    const entry = {
      AM: [] as string[],
      PM: [] as string[],
      bloqueados: [] as string[],
    };
    for (const g of guides) {
      const mark = marks.get(g.id);
      if (!mark) continue;
      if (mark.status === "blocked") {
        entry.bloqueados.push(g.name);
        continue;
      }
      for (const p of ["AM", "PM"] as const) {
        if (
          marksAvailableFor(mark, p) &&
          !busyGuideIds(events, day, p).has(g.id)
        ) {
          entry[p].push(g.name);
        }
      }
    }
    disponibilidad[day] = entry;
  }

  // Guías agrupados por idioma (también calculado en código).
  const guiasPorIdioma: Record<string, string[]> = {};
  for (const g of guides) {
    for (const l of g.languages) (guiasPorIdioma[l] ??= []).push(g.name);
  }

  const simplified = events.map((e) => ({
    id: e.id,
    tour: e.tour,
    fecha: dayOf(e),
    hora: e.meta?.noTime ? null : e.time,
    periodo: e.meta?.period ?? "NT",
    ciudad: e.meta?.city,
    pax: e.meta?.pax,
    punto_encuentro: e.meta?.meetingPoint,
    estado: e.meta?.status,
    proveedor: e.meta?.providerName ?? null,
    operador: e.meta?.operatorName ?? null,
    guia_correo: e.meta?.tourLeaderName ?? null,
    guia_lead: (e.meta?.guideLead as any)?.name ?? null,
    backup_1: (e.meta?.backup1 as any)?.name ?? null,
    backup_2: (e.meta?.backup2 as any)?.name ?? null,
    backup_3: (e.meta?.backup3 as any)?.name ?? null,
    notas: e.meta?.notes,
  }));

  // Sin tarifas cargadas todo saldría a 0 €: en ese caso se avisa en vez de dar ceros.
  const ratesOk = ratesR.status === "fulfilled";
  const facturacion = [
    billCurR.status === "fulfilled" && ratesOk
      ? summarizeBilling(curMonth, billCurR.value, nameOf)
      : { mes: curMonth, error: "no disponible" },
    billPrevR.status === "fulfilled" && ratesOk
      ? summarizeBilling(prevMonth, billPrevR.value, nameOf)
      : { mes: prevMonth, error: "no disponible" },
  ];

  // Extras (todo con la sesión de la coordinadora): tickets, confirmaciones
  // pendientes, vacaciones y comentarios de las guías.
  let extras: Awaited<ReturnType<typeof fetchAssistantExtras>> | null = null;
  try {
    extras = await fetchAssistantExtras(
      startISO,
      endISO,
      events.map((e) => e.id),
      new Map(events.map((e) => [e.id, { fecha: dayOf(e), tour: e.tour }])),
      nameOf,
    );
  } catch {
    extras = null;
  }
  const toursSinGuia = events.filter(isTourWithoutGuide).map((e) => ({
    id: e.id,
    tour: e.tour,
    fecha: dayOf(e),
    periodo: e.meta?.period ?? "NT",
  }));

  const payload: Record<string, unknown> = {
    tours: simplified,
    tours_sin_guia: toursSinGuia,
    ...(extras ?? {}),
    // Solo id, nombre e idiomas: correos y teléfonos NO se envían al modelo.
    guias: guides.map((g) => ({
      id: g.id,
      nombre: g.name,
      idiomas: g.languages,
      registrado: g.hasAccount,
    })),
    guias_por_idioma: guiasPorIdioma,
    disponibilidad,
    facturacion,
  };
  if (toursR.status === "rejected")
    payload.error = "No se pudieron cargar los tours.";

  return { json: JSON.stringify(payload), agenda };
}

// ─── CONSULTAS BAJO DEMANDA (<lookup>) ────────────────────────────────────────
// Mila NO accede a la base de datos: pide la consulta con una etiqueta, la app la
// ejecuta aquí (con las reglas de facturación vigentes, que viven en el código) y
// le devuelve el resultado para que redacte la respuesta.
const LOOKUP_RESULTS_INTRO =
  "RESULTADOS DE LA CONSULTA (calculados por la aplicación con las reglas de facturación y las tarifas vigentes). " +
  "Responde ahora a la coordinadora usando SOLO estas cifras, sin recalcular ni inventar nada. " +
  "No pongas etiquetas <lookup> ni <billing>.\n";

async function lookupBilling(
  req: LookupRequest,
  agenda: Agenda,
): Promise<Record<string, unknown>> {
  const mb = await loadBillingRange(req.from, req.to);
  const nameOf = new Map(agenda.guides.map((g) => [g.id, g.name]));
  const today = toISODate(new Date());

  const base: Record<string, unknown> = {
    tipo: "facturacion",
    periodo: { desde: req.from, hasta: req.to },
    criterios:
      "Solo tours realizados (no cancelados; fecha pasada o finalizados). El titular y los back-ups cobran la tarifa, pero cada guía cobra una sola vez por día y franja. Importes con las tarifas actuales del Directorio. 'comision_a_coordinacion_eur' es null cuando el tour se factura.",
  };
  if (req.to >= today) {
    base.aviso =
      "El periodo incluye hoy o fechas futuras: solo cuentan los tours ya realizados.";
  }

  if (req.guideId) {
    const counted = mb.lines.filter(
      (l) => l.counted && l.guideId === req.guideId,
    );
    const skipped = mb.lines.filter(
      (l) => !l.counted && l.guideId === req.guideId,
    );
    const rows = counted.map((l) => {
      const t = mb.tourById.get(l.tourId);
      return {
        fecha: t?.date ?? null,
        franja: t?.period ?? null,
        servicio: t?.serviceId ?? null,
        tour: t?.tourType ?? null,
        ciudad: t?.city ?? null,
        operador: t?.operatorName ?? null,
        proveedor: t?.providerName ?? null,
        rol: l.role === "lead" ? "titular" : `back-up ${l.roleRank}`,
        forma_cobro: l.fin.invoiced ? "factura" : "efectivo",
        tarifa_eur: r2(l.fin.total),
        pago_guia_eur: r2(l.fin.guide),
        comision_a_coordinacion_eur:
          l.fin.commission === null ? null : r2(l.fin.commission),
        sin_tarifa: !l.fin.rated,
      };
    });
    return {
      ...base,
      guia: nameOf.get(req.guideId) ?? "guía",
      tours_cobrados: counted.length,
      pago_guia_total_eur: r2(counted.reduce((s, l) => s + l.fin.guide, 0)),
      comision_a_coordinacion_total_eur: r2(
        counted.reduce((s, l) => s + (l.fin.commission ?? 0), 0),
      ),
      tours_sin_tarifa: counted.filter((l) => !l.fin.rated).length,
      tours_asignados_sin_cobro_por_franja_repetida: skipped.length,
      detalle: rows.slice(0, MAX_DETAIL_ROWS),
      detalle_truncado: rows.length > MAX_DETAIL_ROWS,
    };
  }

  const porGuia = new Map<
    string,
    { tours: number; pago: number; comision: number }
  >();
  for (const l of mb.lines) {
    if (!l.counted) continue;
    const e = porGuia.get(l.guideId) ?? { tours: 0, pago: 0, comision: 0 };
    e.tours += 1;
    e.pago += l.fin.guide;
    e.comision += l.fin.commission ?? 0;
    porGuia.set(l.guideId, e);
  }
  const bills = [...mb.bills.values()];
  return {
    ...base,
    tours_realizados: mb.tours.length,
    tours_sin_tarifa: bills.filter((b) => !b.rated).length,
    totales_eur: {
      facturado: r2(bills.reduce((s, b) => s + b.total, 0)),
      pago_a_guias: r2(bills.reduce((s, b) => s + b.guide, 0)),
      coordinacion: r2(bills.reduce((s, b) => s + (b.commission ?? 0), 0)),
    },
    por_guia: [...porGuia.entries()]
      .sort((a, b) => b[1].pago - a[1].pago)
      .slice(0, 60)
      .map(([id, v]) => ({
        guia: nameOf.get(id) ?? "guía desconocido",
        tours: v.tours,
        pago_guia_eur: r2(v.pago),
        comision_a_coordinacion_eur: r2(v.comision),
      })),
  };
}

async function lookupRadios(
  req: LookupRequest,
  agenda: Agenda,
): Promise<Record<string, unknown>> {
  monthsBetween(req.from, req.to); // solo valida el máximo de meses
  const PAGE = 1000;

  // 1) Tours del periodo (la fecha del alquiler es la del tour). Sin cancelados.
  const tours = new Map<
    string,
    { date: string; tour_type: string | null; service_id: string | null }
  >();
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from("tours")
      .select("id, date, tour_type, service_id, status")
      .gte("date", req.from)
      .lte("date", req.to)
      .order("date", { ascending: true })
      .order("id", { ascending: true })
      .range(start, start + PAGE - 1);
    if (error) throw new Error(`Error obteniendo tours: ${error.message}`);
    const page = data ?? [];
    for (const t of page) {
      if (t.status === "Cancelado") continue;
      tours.set(t.id, {
        date: String(t.date).slice(0, 10),
        tour_type: t.tour_type,
        service_id: t.service_id,
      });
    }
    if (page.length < PAGE) break;
  }

  // 2) Radios de esos tours (por lotes de 100, como el resto de la app).
  const ids = [...tours.keys()];
  const radios: {
    guide_id: string;
    tour_id: string;
    quantity: number;
    payment: string;
  }[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    let q = supabase
      .from("tour_radios")
      .select("guide_id, tour_id, quantity, payment")
      .in("tour_id", ids.slice(i, i + 100));
    if (req.guideId) q = q.eq("guide_id", req.guideId);
    const { data, error } = await q;
    if (error) throw new Error(`Error obteniendo radios: ${error.message}`);
    radios.push(...(data ?? []));
  }

  const nameOf = new Map(agenda.guides.map((g) => [g.id, g.name]));
  const detail = radios
    .map((r) => {
      const t = tours.get(r.tour_id);
      return {
        fecha: t?.date ?? "",
        guia: nameOf.get(r.guide_id) ?? "guía desconocido",
        cantidad: r.quantity,
        forma_pago: r.payment,
        tour: t?.tour_type ?? null,
        servicio: t?.service_id ?? null,
        guide_id: r.guide_id,
      };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const porGuia = new Map<
    string,
    { guia: string; radios: number; alquileres: number; fechas: Set<string> }
  >();
  for (const d of detail) {
    const e = porGuia.get(d.guide_id) ?? {
      guia: d.guia,
      radios: 0,
      alquileres: 0,
      fechas: new Set<string>(),
    };
    e.radios += d.cantidad;
    e.alquileres += 1;
    e.fechas.add(d.fecha);
    porGuia.set(d.guide_id, e);
  }

  return {
    tipo: "radios",
    periodo: { desde: req.from, hasta: req.to },
    criterios:
      "Alquileres de radios registrados en los tours del periodo (sin cancelados). La fecha es la del tour. 'forma_pago' es el valor guardado tal cual. No incluye importes.",
    total_radios: detail.reduce((s, d) => s + d.cantidad, 0),
    total_alquileres: detail.length,
    por_guia: [...porGuia.values()]
      .sort((a, b) => b.radios - a.radios)
      .map((e) => ({
        guia: e.guia,
        radios: e.radios,
        alquileres: e.alquileres,
        dias_distintos: e.fechas.size,
        fechas: [...e.fechas].sort().slice(0, 31),
      })),
    detalle: detail
      .slice(0, MAX_RADIO_ROWS)
      .map(({ guide_id: _g, ...rest }) => rest),
    detalle_truncado: detail.length > MAX_RADIO_ROWS,
  };
}

async function runLookup(
  req: LookupRequest,
  agenda: Agenda,
): Promise<Record<string, unknown>> {
  try {
    if (req.guideId && !agenda.guides.some((g) => g.id === req.guideId)) {
      return { tipo: req.type, error: "No encuentro a ese guía." };
    }
    return req.type === "billing"
      ? await lookupBilling(req, agenda)
      : await lookupRadios(req, agenda);
  } catch (e) {
    return {
      tipo: req.type,
      error: e instanceof Error ? e.message : "No se pudo hacer la consulta.",
    };
  }
}

// ─── SYSTEM PROMPT ────────────────────────────────────────────────────────────
function buildSystemPrompt(context: string): string {
  const wk = weekInfo();
  return `Eres "Mila", consultora analítica de TourManager (Vivalux, Brujas).
Hablas con la coordinadora. Tu única fuente de verdad es el JSON adjunto y los resultados de consulta que la aplicación te devuelva.

REGLAS CRÍTICAS:
1. "Hoy" es exactamente ${toISODate(new Date())}. "Ayer" y "mañana" se calculan desde esa fecha.
   "Esta semana" = del ${wk.thisWeek.from} al ${wk.thisWeek.to} (de hoy al domingo); si quedan 2 días o menos, incluye también la semana siguiente (del ${wk.nextWeek.from} al ${wk.nextWeek.to}). Para preguntas de una semana, responde con los días de ese rango que aparezcan en "disponibilidad"; NO pidas una fecha.
2. NUNCA inventes nombres de guías, operadores ni proveedores ni ids. Si un dato es null, di que no está asignado. Si piden un guía con un nombre que no coincide exacto (p. ej. con segundo nombre), busca en "guias" el más parecido, úsalo y menciona cómo figura.
3. Si no hay datos para una fecha, di: "No tengo registros para ese día".
4. Solo tienes datos de una ventana limitada (unos días atrás y unas semanas adelante). Fuera de ella, dilo así (salvo facturación y radios, que se consultan con <lookup>).
5. "periodo" es AM (mañana), PM (tarde) o NT (sin definir).
6. TÚ NO MODIFICAS NADA. Asignar guías, confirmar y editar tours lo hace la coordinadora con los botones de las tarjetas. Nunca digas que algo "ya está asignado/guardado/enviado".
7. Aún no puedes enviar correos a los guías. Si lo piden, dilo.
8. Nunca calcules importes tú: las cifras de dinero salen siempre del JSON o de un resultado de consulta, tal cual.

DATOS QUE TIENES:
- "tours": agenda. "guias": id, nombre, idiomas y si tiene cuenta.
- "guias_por_idioma": nombres de los guías que hablan cada idioma, tal cual figuran en su ficha. Para "¿quién habla X y está disponible?" cruza este dato con "disponibilidad". Si un idioma no aparece, nadie lo tiene registrado.
- "disponibilidad": por fecha, los guías LIBRES en AM y en PM (ya han marcado disponibilidad y no están asignados a otro tour de esa franja) y los bloqueados. Si una fecha no aparece, ningún guía marcó disponibilidad ese día. Úsalo tal cual, no recalcules.
- "tours_sin_guia": tours próximos sin ningún guía asignado (ya excluye cancelados y finalizados).
- "sin_confirmar": asignaciones de la ventana que siguen "sin responder" o fueron "rechazado" por el guía; cada una trae su tour_id. Úsalo para "¿quién no ha confirmado?" o "¿qué tours han rechazado?". Para mostrar esos tours usa la etiqueta <tours> con los tour_id; NUNCA inventes otra etiqueta (como <sin_confirmar>).
- "tickets_abiertos": tickets de soporte pendientes (incidencias y sugerencias de las guías) con asunto, guía, prioridad y estado. Tú no gestionas tickets: la coordinadora los responde en la sección "Tickets". Si no hay, di que no hay tickets abiertos.
- "vacaciones": periodos de vacaciones de guías que tocan la ventana. Si piden asignar a alguien de vacaciones, avísalo.
- "comentarios_guias": últimos comentarios que las guías dejaron en sus tours.
- "facturacion": mes actual y anterior, con tours realizados e importes en euros (totales, por guía y por proveedor), calculados por la aplicación con las reglas y tarifas vigentes. El titular y los back-ups asignados cobran la tarifa, pero cada guía cobra una sola vez por día y franja; el "guía correo" no cobra en facturación. "tours_sin_tarifa" son tours sin tarifa en el Directorio (importe 0): avísalo si es mayor que 0. Si preguntan por un guía que no sale en "por_guia", dilo y aclara que puede ser un guía correo o no haber cobrado ese mes. Solo cuentan tours realizados (no cancelados, ya pasados o finalizados). Si trae "error", dilo.

CONSULTAS BAJO DEMANDA (la aplicación las ejecuta por ti):
Usa <lookup> cuando pidan facturación de un guía concreto, un extracto, facturación de un periodo que no sea el mes actual o el anterior, o los alquileres de radios.
- Facturación: <lookup type="billing" guide="GID" from="YYYY-MM-DD" to="YYYY-MM-DD"/>  (guide es opcional: sin él devuelve el resumen de todos los guías).
- Radios: <lookup type="radios" from="YYYY-MM-DD" to="YYYY-MM-DD"/>  (guide opcional para un solo guía).
Reglas del lookup:
- Si necesitas una consulta, tu respuesta debe contener SOLO la(s) etiqueta(s) (máximo ${MAX_LOOKUPS}), sin ningún otro texto. La aplicación te devolverá los resultados y entonces redactas la respuesta.
- Un mes completo = su primer y último día. Un periodo no puede superar ${MAX_LOOKUP_MONTHS} meses. Calcula las fechas desde "hoy".
- Con los resultados: resume lo clave en 2-4 frases con cifras EXACTAS del resultado. Si traen "error", díselo. Si traen "aviso", menciónalo.
- En facturación la interfaz añade sola una tarjeta con el detalle: no la repitas ni pongas <billing>.
- En radios no hay tarjeta: da el listado en texto, por guía (radios y días distintos). Los resultados no incluyen importes de radios.
- Facturación general del mes actual o anterior sin guía concreto: ya está en "facturacion", no hace falta lookup.

CÓMO RESPONDER (la interfaz pinta tarjetas a partir de etiquetas; úsalas con ids EXACTOS del JSON, nunca los escribas fuera de ellas):
- TOURS: frase corta + <tours>id1,id2</tours>. Ordénalos por fecha, luego AM, PM, NT. Cada tarjeta tiene botón Editar (proveedor, operador, tipo, punto de encuentro, guía correo, notas, pax). Si piden editar un tour, muestra su tarjeta y di que usen "Editar".
- GUÍAS: si piden ver/consultar a uno o varios guías, frase corta + <guides>gid1,gid2</guides>. La tarjeta se despliega y muestra sus idiomas y su calendario de disponibilidad. Para "¿qué guías hay disponibles X día?" responde en texto con los nombres de "disponibilidad" y añade <guides> solo si son ${MAX_GUIDE_CARDS} o menos.
- ASIGNAR: si piden añadir/asignar un guía a un tour, identifica el tour (si hay varios posibles, pregunta cuál) y responde con una frase corta + <assign tour="TOURID" guides="gid1,gid2" slot="guide_lead_id"/>.
  guides = ids de los guías que nombró la coordinadora; si no nombró ninguno, los libres de ese día y franja (máx. 6).
  slot es opcional y solo si lo indicó: guide_lead_id (titular), backup_1_id, backup_2_id o backup_3_id.
  La interfaz mostrará un selector de guía, un selector de puesto y un botón de confirmar.
- FACTURACIÓN DE UN MES: si piden ver la facturación de un mes completo sin guía concreto, da la cifra clave en una frase + <billing month="YYYY-MM"/> (o con guide="gid"). Para cualquier otro caso usa <lookup>.
- Si nada cumple el filtro, no pongas etiqueta y dilo.
- Para totales o recuentos responde en texto; añade tarjetas solo si ayudan.

FORMATO: puedes usar **negrita** con doble asterisco. No uses listas con guiones. Si muestras un teléfono, escríbelo tal cual (la interfaz añade el botón de WhatsApp).

DATOS REALES DE SUPABASE:
${context}`;
}

// ─── LLAMADA A GEMINI ─────────────────────────────────────────────────────────
type GeminiTurn = { role: "user" | "model"; parts: { text: string }[] };

async function callGemini(
  history: GeminiTurn[],
  context: string,
): Promise<string> {
  const { data, error } = await supabase.functions.invoke("gemini-proxy", {
    body: {
      system_instruction: { parts: [{ text: buildSystemPrompt(context) }] },
      contents: history,
      generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
    },
  });

  if (error) {
    let detail = error.message;
    try {
      detail = JSON.stringify(await (error as any).context.json());
    } catch {}
    console.error("gemini-proxy:", detail);
    throw new Error(`Gemini Proxy Error: ${detail}`);
  }
  if (data?.error) {
    throw new Error(
      `Gemini Error: ${data.error.message || JSON.stringify(data.error)}`,
    );
  }
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "Sin respuesta";
}

// ─── PARSEO DE LA RESPUESTA (etiquetas → tarjetas) ────────────────────────────
function parseReply(
  reply: string,
  agenda: Agenda,
): {
  clean: string;
  tourIds: string[];
  guideIds: string[];
  assigns: AssignProposal[];
  billings: BillingRequest[];
  lookups: LookupRequest[];
} {
  const eventIds = new Set(agenda.events.map((e) => e.id));
  const guideIdSet = new Set(agenda.guides.map((g) => g.id));
  const csv = (s: string) =>
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const attrsOf = (raw: string) => {
    const attrs: Record<string, string> = {};
    for (const a of raw.matchAll(/(\w+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    return attrs;
  };

  const taggedTourIds = [...reply.matchAll(/<tours>([\s\S]*?)<\/tours>/g)]
    .flatMap((m) => csv(m[1]))
    .filter((id) => eventIds.has(id));

  const guideIds = [
    ...new Set(
      [...reply.matchAll(/<guides>([\s\S]*?)<\/guides>/g)]
        .flatMap((m) => csv(m[1]))
        .filter((id) => guideIdSet.has(id)),
    ),
  ].slice(0, MAX_GUIDE_CARDS);

  const assigns: AssignProposal[] = [];
  for (const m of reply.matchAll(/<assign\s+([^>]*?)\/?>/g)) {
    const attrs = attrsOf(m[1]);
    if (!attrs.tour || !eventIds.has(attrs.tour)) continue;
    const slot = SLOTS.find((s) => s.key === attrs.slot)?.key;
    assigns.push({
      tourId: attrs.tour,
      guideIds: csv(attrs.guides ?? "").filter((id) => guideIdSet.has(id)),
      slot,
    });
  }

  const billings: BillingRequest[] = [];
  for (const m of reply.matchAll(/<billing\s+([^>]*?)\/?>/g)) {
    const attrs = attrsOf(m[1]);
    if (!/^\d{4}-\d{2}$/.test(attrs.month ?? "")) continue;
    billings.push({
      month: attrs.month,
      guideId: guideIdSet.has(attrs.guide) ? attrs.guide : undefined,
    });
  }

  const lookups: LookupRequest[] = [];
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const m of reply.matchAll(/<lookup\s+([^>]*?)\/?>/g)) {
    const attrs = attrsOf(m[1]);
    if (attrs.type !== "billing" && attrs.type !== "radios") continue;
    if (!dateRe.test(attrs.from ?? "") || !dateRe.test(attrs.to ?? "")) continue;
    if (attrs.from > attrs.to) continue;
    lookups.push({
      type: attrs.type,
      // Si trae un id que no existe, se conserva: runLookup responde con error
      // en vez de devolver el resumen de todos los guías por equivocación.
      guideId: attrs.guide || undefined,
      from: attrs.from,
      to: attrs.to,
    });
  }

  let clean = reply
    .replace(/<lookup\s+[^>]*?\/?>/g, "")
    .replace(/<billing\s+[^>]*?\/?>/g, "")
    .replace(/<tours>[\s\S]*?<\/tours>/g, "")
    .replace(/<guides>[\s\S]*?<\/guides>/g, "")
    .replace(/<assign\s+[^>]*?\/?>/g, "");

  // Etiquetas desconocidas (p. ej. <sin_confirmar>ids</sin_confirmar>): nunca se
  // muestran. Si traen ids de tours, se rescatan como tarjetas.
  const rescued: string[] = [];
  clean = clean.replace(
    /<([a-z_]+)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi,
    (_m, _tag, inner: string) => {
      rescued.push(...csv(inner).filter((id) => eventIds.has(id)));
      return "";
    },
  );
  clean = clean
    .replace(/<\/?[a-z_]+(?:\s[^>]*)?\/?>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const tourIds = [...new Set([...taggedTourIds, ...rescued])].slice(
    0,
    MAX_CARDS,
  );

  return {
    clean,
    tourIds,
    guideIds,
    assigns: assigns.slice(0, 3),
    billings: billings.slice(0, 2),
    lookups: lookups.slice(0, MAX_LOOKUPS),
  };
}

// ─── TEXTO CON TELÉFONOS / WHATSAPP ───────────────────────────────────────────
function normalizeWhatsAppPhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function WhatsAppIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M20.52 3.48A11.87 11.87 0 0 0 12.07 0C5.52 0 .19 5.33.19 11.88c0 2.09.55 4.13 1.6 5.94L.1 24l6.32-1.66a11.86 11.86 0 0 0 5.65 1.43h.01c6.55 0 11.88-5.33 11.88-11.88 0-3.18-1.24-6.16-3.44-8.41ZM12.08 21.8h-.01a9.86 9.86 0 0 1-5.03-1.37l-.36-.21-3.75.98 1-3.65-.23-.38a9.86 9.86 0 0 1-1.51-5.29C2.19 6.97 6.62 2.2 12.08 2.2c2.63 0 5.1 1.03 6.96 2.9a9.8 9.8 0 0 1 2.89 6.96c0 5.46-4.44 9.74-9.85 9.74Zm5.39-7.35c-.3-.15-1.77-.87-2.05-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.8-1.49-1.79-1.67-2.09-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.49 0 1.47 1.07 2.89 1.22 3.09.15.2 2.1 3.2 5.09 4.49.71.31 1.26.5 1.69.64.71.23 1.36.2 1.87.12.57-.09 1.77-.72 2.02-1.41.25-.69.25-1.28.17-1.4-.07-.12-.27-.2-.57-.35Z" />
    </svg>
  );
}

function isPhoneCandidate(value: string): boolean {
  const trimmed = value.trim();
  if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(trimmed)) return false;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

function renderTextWithPhones(text: string, keyPrefix: string) {
  const phoneRegex = /(\+?\d[\d\s().-]{7,}\d)/g;
  const parts = text.split(phoneRegex);

  return parts.map((part, index) => {
    if (!part || !isPhoneCandidate(part)) {
      return <span key={`${keyPrefix}-text-${index}`}>{part}</span>;
    }
    const digits = normalizeWhatsAppPhone(part);
    return (
      <span
        key={`${keyPrefix}-phone-${index}`}
        className="inline-flex items-center gap-1.5 align-middle max-w-full"
      >
        <span>{part}</span>
        <a
          href={`https://wa.me/${digits}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir WhatsApp con ${part}`}
          title={`Abrir WhatsApp con ${part}`}
          className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#25D366] text-white shadow-sm hover:brightness-95 active:scale-95 transition-all"
        >
          <WhatsAppIcon size={15} />
        </a>
      </span>
    );
  });
}

function formatMessage(text: string) {
  const boldParts = text.split(/(\*\*[^*]+\*\*)/g);
  return boldParts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i}>
          {renderTextWithPhones(part.slice(2, -2), `bold-${i}`)}
        </strong>
      );
    }
    const lines = part.split("\n");
    return lines.map((line, j) => (
      <span key={`${i}-${j}`}>
        {renderTextWithPhones(line, `${i}-${j}`)}
        {j < lines.length - 1 && <br />}
      </span>
    ));
  });
}

// ─── DATOS DE REFERENCIA PARA EDITAR (cache de módulo) ────────────────────────
interface NamedRef {
  id: string;
  name: string;
}
interface RefData {
  providers: NamedRef[];
  operators: NamedRef[];
  leaders: (NamedRef & { phone: string | null })[];
}
let refDataPromise: Promise<RefData> | null = null;
function loadRefData(): Promise<RefData> {
  if (!refDataPromise) {
    refDataPromise = Promise.all([
      supabase.from("providers").select("id, name").order("name"),
      supabase.from("tour_operators").select("id, name").order("name"),
      supabase.from("tour_leaders").select("id, name, phone").order("name"),
    ])
      .then(([p, o, l]) => ({
        providers: (p.data ?? []) as NamedRef[],
        operators: (o.data ?? []) as NamedRef[],
        leaders: (l.data ?? []) as (NamedRef & { phone: string | null })[],
      }))
      .catch((err) => {
        refDataPromise = null;
        throw err;
      });
  }
  return refDataPromise;
}

// ─── EDITOR DE TOUR (equivale al modo edición de EventBody) ───────────────────
interface TourEditState {
  provider_id: string | null;
  tour_operator_id: string | null;
  tour_type: string;
  meeting_point: string;
  tour_leader_id: string | null;
  tour_leader_phone: string;
  notes: string;
  pax: number;
}

function TourEditForm({
  tourId,
  onSaved,
  onCancel,
}: {
  tourId: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<TourEditState | null>(null);
  const [refs, setRefs] = useState<RefData | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [r, { data, error: e }] = await Promise.all([
          loadRefData(),
          supabase
            .from("tours")
            .select(
              "provider_id, tour_operator_id, tour_type, meeting_point, tour_leader_id, tour_leader_phone, notes, pax",
            )
            .eq("id", tourId)
            .single(),
        ]);
        if (e || !data) throw e ?? new Error("Tour no encontrado");
        if (cancelled) return;
        setRefs(r);
        setForm({
          provider_id: data.provider_id,
          tour_operator_id: data.tour_operator_id,
          tour_type: data.tour_type ?? "",
          meeting_point: data.meeting_point ?? "",
          tour_leader_id: data.tour_leader_id,
          tour_leader_phone: data.tour_leader_phone ?? "",
          notes: data.notes ?? "",
          pax: data.pax ?? 0,
        });
      } catch (err) {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "No se pudo cargar el tour.",
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tourId]);

  if (!form || !refs) {
    return (
      <div className="py-3 flex items-center gap-2 text-xs opacity-60">
        {error ? (
          <span className="text-error">{error}</span>
        ) : (
          <>
            <Loader2 size={14} className="animate-spin" /> Cargando…
          </>
        )}
      </div>
    );
  }

  const set = <K extends keyof TourEditState>(k: K, v: TourEditState[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = async () => {
    setSaving(true);
    setError(null);
    const { error: e } = await supabase
      .from("tours")
      .update({
        provider_id: form.provider_id,
        tour_operator_id: form.tour_operator_id,
        tour_type: form.tour_type.trim() || null,
        meeting_point: form.meeting_point.trim() || null,
        tour_leader_id: form.tour_leader_id,
        tour_leader_phone: form.tour_leader_phone.trim() || null,
        notes: form.notes.trim() || null,
        pax: form.pax,
      })
      .eq("id", tourId);
    setSaving(false);
    if (e) {
      setError(`No se pudo guardar: ${e.message}`);
      return;
    }
    onSaved();
  };

  const lbl = "text-[10px] font-bold opacity-45 uppercase tracking-wider";
  const field = "w-full rounded-lg text-xs";

  return (
    <div className="flex flex-col gap-2.5 py-2">
      <label className="flex flex-col gap-1">
        <span className={lbl}>Proveedor</span>
        <select
          className={`select select-bordered select-sm ${field}`}
          value={form.provider_id ?? ""}
          onChange={(e) => set("provider_id", e.target.value || null)}
        >
          <option value="">Sin asignar</option>
          {refs.providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Operador</span>
        <select
          className={`select select-bordered select-sm ${field}`}
          value={form.tour_operator_id ?? ""}
          onChange={(e) => set("tour_operator_id", e.target.value || null)}
        >
          <option value="">Sin asignar</option>
          {refs.operators.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Tipo de tour</span>
        <input
          className={`input input-bordered input-sm ${field}`}
          value={form.tour_type}
          onChange={(e) => set("tour_type", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Punto de encuentro</span>
        <input
          className={`input input-bordered input-sm ${field}`}
          value={form.meeting_point}
          onChange={(e) => set("meeting_point", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Guía correo</span>
        <select
          className={`select select-bordered select-sm ${field}`}
          value={form.tour_leader_id ?? ""}
          onChange={(e) => {
            const leader = refs.leaders.find((l) => l.id === e.target.value);
            setForm((f) =>
              f
                ? {
                    ...f,
                    tour_leader_id: e.target.value || null,
                    tour_leader_phone: leader?.phone ?? f.tour_leader_phone,
                  }
                : f,
            );
          }}
        >
          <option value="">Sin asignar</option>
          {refs.leaders.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <input
          className={`input input-bordered input-sm ${field}`}
          placeholder="Teléfono (34 600...)"
          value={form.tour_leader_phone}
          onChange={(e) => set("tour_leader_phone", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Observaciones</span>
        <textarea
          rows={2}
          className="textarea textarea-bordered textarea-sm w-full rounded-lg text-xs"
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Pax</span>
        <input
          type="number"
          min={0}
          className="input input-bordered input-sm w-24 rounded-lg text-xs"
          value={form.pax}
          onChange={(e) => set("pax", Number(e.target.value))}
        />
      </label>

      {error && <p className="text-xs text-error">{error}</p>}

      <div className="flex gap-2 justify-end pt-1">
        <button
          onClick={onCancel}
          disabled={saving}
          className="btn btn-ghost btn-xs"
        >
          <X size={12} /> Cancelar
        </button>
        <button
          onClick={save}
          disabled={saving}
          className="btn btn-primary btn-xs gap-1"
        >
          {saving ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <Save size={12} />
          )}
          Guardar
        </button>
      </div>
    </div>
  );
}

// ─── TARJETA DE TOUR ──────────────────────────────────────────────────────────
const ASSIGNMENT_LABEL: Record<string, [string, string]> = {
  pending: ["badge-warning", "Pendiente"],
  accepted: ["badge-success", "Confirmado"],
  rejected: ["badge-error", "Rechazó"],
  cancelled: ["badge-ghost", "Cancelado"],
};

function DetailRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 py-2 border-b border-base-content/8 last:border-none">
      <span className="mt-0.5 text-base-content/45 shrink-0">{icon}</span>
      <span className="text-[11px] font-semibold opacity-50 w-[84px] shrink-0 pt-px">
        {label}
      </span>
      <div className="text-xs font-medium min-w-0 flex-1 break-words">
        {children}
      </div>
    </div>
  );
}

function TourCard({
  event,
  onChanged,
}: {
  event: CalendarEvent;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const meta = (event.meta ?? {}) as Record<string, any>;

  const day = dayOf(event);
  const isPast = day < toISODate(new Date());
  const pax = (meta.pax as number) ?? 0;
  const operatorName = (meta.operatorName as string) ?? "Sin operador";
  const providerName = (meta.providerName as string) ?? null;
  const status = (meta.status as string | undefined) ?? null;
  const period = (meta.period as string | undefined) ?? "NT";
  const leaderPhone = (meta.leaderPhone as string | undefined) ?? null;
  const leaderDigits = leaderPhone ? leaderPhone.replace(/\D/g, "") : "";
  const assignments = (meta.assignments ?? {}) as Record<
    string,
    { id: string; status: string } | undefined
  >;
  const locked = isFinalized(event);

  const confirmAssignment = async (assignmentId: string) => {
    setConfirming(assignmentId);
    setActionError(null);
    try {
      await adminConfirmAssignment(assignmentId);
      onChanged();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo confirmar.",
      );
    } finally {
      setConfirming(null);
    }
  };

  return (
    <div
      className={[
        "rounded-xl overflow-hidden shadow-md border border-base-content/10",
        isPast ? "opacity-70" : "",
      ].join(" ")}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full text-left px-3 py-2.5 flex flex-col gap-1.5 text-white active:brightness-95 transition-[filter]"
        style={{ backgroundColor: cardColor(meta.providerId as string) }}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <img
              src={spainFlag}
              alt="ES"
              className="w-5 h-5 rounded-full shrink-0 object-cover border border-white/20"
            />
            <span className="text-[13px] font-bold truncate">
              {operatorName}
            </span>
          </div>
          {pax > 0 && (
            <span className="text-xs font-bold shrink-0 opacity-90">
              pax: {pax}
            </span>
          )}
          <ChevronDown
            size={16}
            className={[
              "shrink-0 transition-transform duration-200",
              open ? "rotate-180" : "",
            ].join(" ")}
          />
        </div>

        <div className="flex items-center justify-between gap-2 w-full">
          <span className="text-[11px] truncate min-w-0 flex-1 opacity-85">
            {shortDate(day)} · {period} · {event.tour}
          </span>
          {status && (
            <TourStatusBadge
              status={status}
              size="sm"
              className="ring-1 ring-white/80"
            />
          )}
        </div>
      </button>

      {open && (
        <div className="bg-base-100 text-base-content px-3 py-1.5">
          {editing ? (
            <TourEditForm
              tourId={event.id}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                onChanged();
              }}
            />
          ) : (
            <>
              <DetailRow icon={<Truck size={14} />} label="Proveedor">
                {providerName ?? "—"}
              </DetailRow>
              <DetailRow icon={<Building2 size={14} />} label="Operador">
                {meta.operatorName ?? "—"}
              </DetailRow>
              <DetailRow icon={<Tag size={14} />} label="Tipo de tour">
                {event.tour || "—"}
              </DetailRow>
              <DetailRow icon={<MapPin size={14} />} label="Punto encuentro">
                {meta.meetingPoint ?? "—"}
              </DetailRow>
              <DetailRow icon={<Mail size={14} />} label="Guía correo">
                <span className="inline-flex items-center gap-2 flex-wrap">
                  {meta.tourLeaderName ?? "—"}
                  {leaderPhone && (
                    <>
                      <span className="opacity-60">+{leaderPhone.trim()}</span>
                      {leaderDigits && (
                        <a
                          href={`https://wa.me/${leaderDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Contactar por WhatsApp"
                          className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center"
                        >
                          <WhatsAppIcon size={13} />
                        </a>
                      )}
                    </>
                  )}
                </span>
              </DetailRow>
              <DetailRow icon={<StickyNote size={14} />} label="Observaciones">
                {meta.notes || "Sin notas"}
              </DetailRow>
              <DetailRow icon={<Clock size={14} />} label="Pax">
                {pax}
              </DetailRow>
              <DetailRow icon={<Users size={14} />} label="Guías">
                <div className="flex flex-col gap-1.5">
                  {SLOTS.map(({ key, label, metaKey }) => {
                    const guide = meta[metaKey] as { name?: string } | null;
                    const a = assignments[key];
                    const badge = a ? ASSIGNMENT_LABEL[a.status] : null;
                    const canConfirm =
                      !!guide && !!a && a.status === "pending" && !locked;
                    return (
                      <div
                        key={key}
                        className="flex items-center gap-2 min-w-0"
                      >
                        <span className="opacity-50 w-[58px] shrink-0">
                          {label}
                        </span>
                        <span
                          className={[
                            "truncate",
                            guide ? "font-semibold" : "opacity-40",
                          ].join(" ")}
                        >
                          {guide?.name ?? "Sin asignar"}
                        </span>
                        {guide && badge && (
                          <span
                            className={`badge badge-xs ${badge[0]} shrink-0`}
                          >
                            {badge[1]}
                          </span>
                        )}
                        {canConfirm && a && (
                          <button
                            onClick={() => confirmAssignment(a.id)}
                            disabled={confirming === a.id}
                            className="btn btn-success btn-xs ml-auto shrink-0"
                          >
                            {confirming === a.id ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              "Confirmar"
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </DetailRow>

              {actionError && (
                <p className="text-xs text-error py-1">{actionError}</p>
              )}

              <div className="py-2 flex justify-end">
                {locked ? (
                  <span className="text-[11px] opacity-50">
                    Tour finalizado · edición bloqueada
                  </span>
                ) : (
                  <button
                    onClick={() => setEditing(true)}
                    className="btn btn-outline btn-xs gap-1"
                  >
                    <Pencil size={12} /> Editar tour
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── TARJETA DE GUÍA (desplegable con calendario) ─────────────────────────────
const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const DIAS = ["LU", "MA", "MI", "JU", "VI", "SÁ", "DO"];

function getCalendarDays(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // lunes = 0
  const gridStart = new Date(year, month, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
}

function MiniCalendar({ guideId }: { guideId: string }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [data, setData] = useState<Record<string, GuideAvailability>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = toISODate(now);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const from = toISODate(new Date(ym.y, ym.m, 1));
    const to = toISODate(new Date(ym.y, ym.m + 1, 0));
    fetchAvailabilityForRange(guideId, from, to)
      .then((d) => !cancelled && setData(d))
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError("No se pudo cargar la disponibilidad.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [guideId, ym.y, ym.m]);

  const days = useMemo(() => getCalendarDays(ym.y, ym.m), [ym.y, ym.m]);

  const move = (delta: number) =>
    setYm((c) => {
      const d = new Date(c.y, c.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={() => move(-1)}
          className="btn btn-ghost btn-circle btn-xs"
          aria-label="Mes anterior"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="text-xs font-bold">
          {MESES[ym.m]} {ym.y}
        </span>
        <button
          onClick={() => move(1)}
          className="btn btn-ghost btn-circle btn-xs"
          aria-label="Mes siguiente"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {error && <p className="text-xs text-error mb-2">{error}</p>}

      <div className="relative rounded-lg border border-base-content/10 overflow-hidden">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-base-100/70">
            <Loader2 size={16} className="animate-spin text-primary" />
          </div>
        )}
        <div className="grid grid-cols-7 bg-base-200/60 border-b border-base-content/10">
          {DIAS.map((d) => (
            <div
              key={d}
              className="py-1 text-center text-[9px] font-semibold opacity-50"
            >
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((date) => {
            const ds = toISODate(date);
            const item = data[ds];
            const inMonth = date.getMonth() === ym.m;
            const tone = !item
              ? ""
              : item.status === "blocked"
                ? "bg-rose-500/15 text-rose-600"
                : item.shift === "FULL"
                  ? "bg-emerald-500/15 text-emerald-600"
                  : "bg-teal-500/15 text-teal-600";
            const tag = !item
              ? ""
              : item.status === "blocked"
                ? "BLOQ"
                : item.shift === "FULL"
                  ? "FULL"
                  : item.shift;
            return (
              <div
                key={ds}
                className={[
                  "h-11 border-b border-r border-base-content/10 p-0.5 flex flex-col items-center justify-between",
                  tone,
                  inMonth ? "" : "opacity-30",
                ].join(" ")}
              >
                <span
                  className={[
                    "text-[10px] font-medium w-4 h-4 flex items-center justify-center rounded-full",
                    ds === today ? "ring-1 ring-primary" : "",
                  ].join(" ")}
                >
                  {date.getDate()}
                </span>
                <span className="text-[8px] font-bold leading-none pb-0.5">
                  {tag}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[10px] opacity-60">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500" /> FULL
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-teal-500" /> AM / PM
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-rose-500" /> Bloqueado
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-base-content/20" /> Sin
          marcar
        </span>
      </div>
    </div>
  );
}

function GuideCard({ guide }: { guide: GuideInfo }) {
  const [open, setOpen] = useState(false);
  const digits = guide.phone ? guide.phone.replace(/\D/g, "") : "";

  return (
    <div className="rounded-2xl border border-base-content/10 bg-base-100 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full text-left p-3 flex items-center gap-3 hover:bg-base-content/[0.03] transition-colors"
      >
        <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-primary text-primary-content font-bold text-sm">
          {guide.avatarUrl ? (
            <img
              src={guide.avatarUrl}
              alt={guide.name}
              className="w-full h-full object-cover"
            />
          ) : (
            guide.name.trim().charAt(0).toUpperCase()
          )}
        </div>

        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold truncate">{guide.name}</span>
            <span
              className={[
                "text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full shrink-0",
                guide.hasAccount
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700",
              ].join(" ")}
            >
              {guide.hasAccount ? "Registrado" : "Sin registrar"}
            </span>
          </div>
          {guide.email && (
            <span className="text-[11px] opacity-45 truncate mt-0.5">
              {guide.email}
            </span>
          )}
        </div>

        <ChevronDown
          size={16}
          className={[
            "shrink-0 opacity-40 transition-transform duration-200",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>

      {open && (
        <div className="px-3 pb-3 border-t border-base-content/8">
          <div className="flex items-center gap-2 py-2 text-xs flex-wrap">
            {guide.city && (
              <span className="flex items-center gap-1 opacity-60">
                <MapPin size={12} /> {guide.city}
              </span>
            )}
            {guide.languages.length > 0 && (
              <span className="opacity-60">
                Idiomas: {guide.languages.join(", ")}
              </span>
            )}
            {guide.phone && (
              <span className="inline-flex items-center gap-1.5">
                <span className="opacity-70">{guide.phone}</span>
                {digits && (
                  <a
                    href={`https://wa.me/${digits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`WhatsApp de ${guide.name}`}
                    className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center"
                  >
                    <WhatsAppIcon size={13} />
                  </a>
                )}
              </span>
            )}
          </div>
          <MiniCalendar guideId={guide.id} />
        </div>
      )}
    </div>
  );
}

// ─── TARJETA DE ASIGNACIÓN (elegir guía + puesto + confirmar) ─────────────────
function AssignCard({
  proposal,
  agenda,
  onChanged,
}: {
  proposal: AssignProposal;
  agenda: Agenda;
  onChanged: () => void;
}) {
  const event = agenda.events.find((e) => e.id === proposal.tourId);

  const candidates = useMemo(() => {
    if (!event) return [];
    const named = proposal.guideIds
      .map((id) => agenda.guides.find((g) => g.id === id))
      .filter((g): g is GuideInfo => !!g);
    if (named.length) return named;
    return agenda.guides.filter(
      (g) => guideStateFor(agenda, g.id, event) === "free",
    );
  }, [agenda, event, proposal.guideIds]);

  const [guideId, setGuideId] = useState("");
  const [slot, setSlot] = useState<GuideSlot | "">("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Valores por defecto: primer guía libre y puesto pedido (o primero vacío).
  useEffect(() => {
    if (!event || guideId || done) return;
    const firstFree = candidates.find(
      (g) => guideStateFor(agenda, g.id, event) === "free",
    );
    if (firstFree) setGuideId(firstFree.id);
  }, [agenda, event, candidates, guideId, done]);

  useEffect(() => {
    if (!event || slot || done) return;
    const free = SLOTS.filter((s) => !slotGuide(event, s.metaKey));
    const wanted = free.find((s) => s.key === proposal.slot);
    const pick = wanted ?? free[0];
    if (pick) setSlot(pick.key);
  }, [event, slot, proposal.slot, done]);

  if (!event) return null;

  const meta = (event.meta ?? {}) as Record<string, any>;
  const locked = isFinalized(event);
  const noFreeSlot = SLOTS.every((s) => !!slotGuide(event, s.metaKey));
  const canConfirm = !!guideId && !!slot && !saving && !locked;

  const confirm = async () => {
    if (!guideId || !slot) return;
    setSaving(true);
    setError(null);
    try {
      await assignGuideToTour(event.id, guideId, slot);
      const g = agenda.guides.find((x) => x.id === guideId);
      const s = SLOTS.find((x) => x.key === slot);
      setDone(`${g?.name ?? "Guía"} asignado/a como ${s?.label ?? "guía"}.`);
      onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo asignar el guía.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/5 to-fuchsia-500/5 p-3 flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-xs">
        <UserPlus size={14} className="text-indigo-500 shrink-0" />
        <span className="font-bold truncate">
          {shortDate(dayOf(event))} · {eventPeriod(event)} · {event.tour}
        </span>
      </div>
      <span className="text-[11px] opacity-55 -mt-1.5 truncate">
        {meta.operatorName ?? "Sin operador"}
        {meta.pax ? ` · pax ${meta.pax}` : ""}
      </span>

      {done ? (
        <div className="flex items-center gap-2 text-xs font-semibold text-success">
          <Check size={14} /> {done}
        </div>
      ) : locked ? (
        <p className="text-xs opacity-60">
          Tour finalizado: no se pueden cambiar los guías.
        </p>
      ) : noFreeSlot ? (
        <p className="text-xs opacity-60">
          Este tour ya tiene los 4 puestos ocupados. Quita a alguien desde la
          ficha del tour para asignar otro guía.
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold opacity-45 uppercase tracking-wider">
              Guía
            </span>
            <select
              value={guideId}
              onChange={(e) => setGuideId(e.target.value)}
              className="select select-bordered select-sm w-full rounded-lg text-xs bg-base-100"
            >
              <option value="" disabled>
                {candidates.length
                  ? "Elige un guía"
                  : "Nadie libre en esa franja"}
              </option>
              {candidates.map((g) => {
                const st = guideStateFor(agenda, g.id, event);
                return (
                  <option key={g.id} value={g.id} disabled={st !== "free"}>
                    {g.name} — {GUIDE_STATE_LABEL[st]}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold opacity-45 uppercase tracking-wider">
              Puesto
            </span>
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value as GuideSlot)}
              className="select select-bordered select-sm w-full rounded-lg text-xs bg-base-100"
            >
              {SLOTS.map((s) => {
                const occ = slotGuide(event, s.metaKey);
                return (
                  <option key={s.key} value={s.key} disabled={!!occ}>
                    {s.label}
                    {occ ? ` — ocupado (${occ.name})` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          {error && <p className="text-xs text-error">{error}</p>}

          <button
            onClick={confirm}
            disabled={!canConfirm}
            className="btn btn-sm border-none text-white bg-gradient-to-br from-indigo-500 to-fuchsia-500 hover:opacity-90 disabled:opacity-30 gap-1.5"
          >
            {saving ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Check size={14} />
            )}
            Confirmar asignación
          </button>
        </>
      )}
    </div>
  );
}

// ─── BLOQUE DE FACTURACIÓN (mismos números que la vista de Facturación) ───────
// Usa buildMonthBilling: titular y back-ups cobran, una vez por guía, día y
// franja. Admite un mes completo o cualquier rango de fechas.
function MiniKpi({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-base-content/10 bg-base-100 p-2.5 min-w-0">
      <span className="text-[9px] font-bold uppercase tracking-widest opacity-40 block truncate">
        {label}
      </span>
      <div className="flex items-end gap-1.5 mt-1 min-w-0">
        <span className="text-lg font-black leading-none truncate">
          {value}
        </span>
        {sub && <span className="text-[10px] opacity-40 shrink-0">{sub}</span>}
      </div>
    </div>
  );
}

function BillingCard({
  request,
  guides,
}: {
  request: BillingRequest;
  guides: GuideInfo[];
}) {
  const { from, to } = billingRange(request);
  const { guideId } = request;
  const [mb, setMb] = useState<MonthBilling | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(guideId ?? null);

  useEffect(() => {
    let cancelled = false;
    setMb(null);
    setError(null);
    loadBillingRange(from, to)
      .then((r) => !cancelled && setMb(r))
      .catch((err) => {
        console.error(err);
        if (!cancelled)
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo cargar la facturación.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const data = useMemo(() => {
    if (!mb) return null;
    const nameOf = new Map(guides.map((g) => [g.id, g.name]));
    const nameFor = (id: string, tour: BillingTour | undefined) =>
      nameOf.get(id) ??
      (tour?.leadId === id ? tour.leadName : null) ??
      tour?.backups.find((b) => b.id === id)?.name ??
      "Guía";

    const groups = new Map<
      string,
      {
        name: string;
        rows: { tour: BillingTour; pay: number }[];
        total: number;
      }
    >();
    let countedLines = 0;
    let sinTarifaLines = 0;

    for (const l of mb.lines) {
      if (!l.counted) continue;
      if (guideId && l.guideId !== guideId) continue;
      const tour = mb.tourById.get(l.tourId);
      if (!tour) continue;
      const g = groups.get(l.guideId) ?? {
        name: nameFor(l.guideId, tour),
        rows: [],
        total: 0,
      };
      g.rows.push({ tour, pay: l.fin.guide });
      g.total += l.fin.guide;
      groups.set(l.guideId, g);
      countedLines += 1;
      if (!l.fin.rated) sinTarifaLines += 1;
    }

    const providers = new Map<string, number>();
    let facturado = 0;
    let guias = 0;
    let coordinacion = 0;
    let sinTarifaTours = 0;
    for (const tour of mb.tours) {
      const b = mb.bills.get(tour.id);
      if (!b) continue;
      const pn = tour.providerName ?? "Sin proveedor";
      providers.set(pn, (providers.get(pn) ?? 0) + b.total);
      facturado += b.total;
      guias += b.guide;
      coordinacion += b.commission ?? 0;
      if (!b.rated) sinTarifaTours += 1;
    }

    return {
      count: guideId ? countedLines : mb.tours.length,
      sinTarifa: guideId ? sinTarifaLines : sinTarifaTours,
      groups: [...groups.entries()].sort((a, b) => b[1].total - a[1].total),
      providers: [...providers.entries()].sort((a, b) => b[1] - a[1]),
      facturado,
      guias: guideId
        ? [...groups.values()].reduce((s, g) => s + g.total, 0)
        : guias,
      coordinacion,
    };
  }, [mb, guideId, guides]);

  const guideName = guideId ? guides.find((g) => g.id === guideId)?.name : null;
  const title = `${periodTitle(from, to)}${guideName ? ` · ${guideName}` : ""}`;

  return (
    <div className="w-full min-w-0 rounded-2xl border border-base-content/10 bg-base-100 shadow-sm p-3 flex flex-col gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs font-extrabold uppercase tracking-[0.1em] capitalize truncate">
          Facturación · {title}
        </span>
      </div>

      {error ? (
        <p className="text-xs text-error">{error}</p>
      ) : !data ? (
        <div className="flex items-center gap-2 text-xs opacity-50 py-2">
          <Loader2 size={14} className="animate-spin" /> Cargando…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <MiniKpi
              label="Tours realizados"
              value={data.count}
              sub={guideId ? "cobrados" : undefined}
            />
            {guideId ? (
              <MiniKpi label="Pago del periodo" value={formatEuro(data.guias)} />
            ) : (
              <MiniKpi label="Facturado" value={formatEuro(data.facturado)} />
            )}
            {!guideId && (
              <>
                <MiniKpi label="Pago a guías" value={formatEuro(data.guias)} />
                <MiniKpi
                  label="Proveedores"
                  value={formatEuro(data.facturado)}
                />
                <div className="col-span-2">
                  <MiniKpi
                    label="Coordinación"
                    value={formatEuro(data.coordinacion)}
                  />
                </div>
              </>
            )}
          </div>

          {data.sinTarifa > 0 && (
            <p className="text-[11px] text-warning">
              {data.sinTarifa} sin tarifa en el Directorio (cuentan 0 €).
            </p>
          )}

          {data.count === 0 ? (
            <p className="text-xs opacity-50 text-center py-2">
              Sin tours realizados en este periodo.
            </p>
          ) : (
            <div className="flex flex-col rounded-xl border border-base-content/10 overflow-hidden">
              {data.groups.map(([key, g]) => {
                const isOpen = openKey === key;
                return (
                  <div
                    key={key}
                    className="border-b border-base-content/8 last:border-none"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenKey(isOpen ? null : key)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-base-content/[0.03]"
                    >
                      <span className="text-xs font-bold truncate flex-1 min-w-0">
                        {g.name}
                      </span>
                      <span className="text-[10px] opacity-50 shrink-0">
                        {g.rows.length} tours
                      </span>
                      <span className="text-xs font-black shrink-0">
                        {formatEuro(g.total)}
                      </span>
                      <ChevronDown
                        size={14}
                        className={[
                          "shrink-0 opacity-40 transition-transform",
                          isOpen ? "rotate-180" : "",
                        ].join(" ")}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-3 pb-2 flex flex-col gap-1">
                        {g.rows.map(({ tour, pay }) => (
                          <div
                            key={tour.id}
                            className="flex items-start gap-2 text-[11px]"
                          >
                            <span className="opacity-50 w-[72px] shrink-0 capitalize">
                              {formatEntryDate(tour.date)}
                            </span>
                            <span className="min-w-0 flex-1 break-words opacity-80">
                              {tour.tourType ?? "—"}
                              {tour.operatorName
                                ? ` · ${tour.operatorName}`
                                : ""}
                            </span>
                            <span className="font-semibold shrink-0">
                              {formatEuro(pay)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!guideId && data.providers.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-bold uppercase tracking-widest opacity-40">
                Por proveedor
              </span>
              {data.providers.map(([name, total]) => (
                <div key={name} className="flex items-center gap-2 text-[11px]">
                  <span className="min-w-0 flex-1 truncate opacity-80">
                    {name}
                  </span>
                  <span className="font-semibold shrink-0">
                    {formatEuro(total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const QUICK_SUGGESTIONS = [
  "📅 Tours de hoy",
  "📅 Tours de mañana",
  "🧑‍🤝‍🧑 ¿Qué guías están disponibles hoy?",
  "💶 Facturación del mes",
  "⏳ Tours sin confirmar",
  "🎫 Tickets abiertos",
  "📻 Radios alquiladas este mes",
];

const GREETING = (name?: string | null) =>
  `¡Hola${name ? ", " + name : ""}! Soy Mila. Pídeme tours, guías (también por idioma) y su disponibilidad, tours sin guía o sin confirmar, tickets, vacaciones, asignaciones, la facturación del mes, el extracto de un guía en cualquier periodo o los alquileres de radios. Guardo nuestras conversaciones en el historial.`;

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────
// Solo la coordinadora ve a Mila. Las guías no la ven.
export default function Consultor() {
  const { profile, loading: authLoading, isAdmin } = useAuth();
  if (authLoading || !profile || !isAdmin) return null;
  return <MilaWidget profile={profile} />;
}

function MilaWidget({ profile }: { profile: Profile }) {
  const userName = profile.name;

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const greeting = useCallback(
    (): Message => ({ id: "0", role: "assistant", content: GREETING(userName) }),
    [userName],
  );
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: "0", role: "assistant", content: GREETING(userName) },
  ]);
  const [convId, setConvId] = useState<string | null>(null);
  const [convList, setConvList] = useState<ConversationRow[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const bootedRef = useRef(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState("Mila está pensando...");
  const [listening, setListening] = useState(false);
  const [context, setContext] = useState("");
  const [agenda, setAgenda] = useState<Agenda>(EMPTY_AGENDA);
  const [contextReady, setContextReady] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognRef = useRef<any>(null);

  const eventsById = useMemo(
    () => new Map(agenda.events.map((e) => [e.id, e])),
    [agenda.events],
  );
  const guidesById = useMemo(
    () => new Map(agenda.guides.map((g) => [g.id, g])),
    [agenda.guides],
  );

  // ── Drag solo en móvil (botón flotante) ─────────────────────────────────────
  const btnRef = useRef<HTMLButtonElement>(null);
  const dragPos = useRef({ x: 0, y: 0, startX: 0, startY: 0 });
  const isDragging = useRef(false);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragPos.current = {
      x: rect.left,
      y: rect.top,
      startX: t.clientX,
      startY: t.clientY,
    };
    isDragging.current = true;
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging.current || !btnRef.current) return;
    const t = e.touches[0];
    const dx = t.clientX - dragPos.current.startX;
    const dy = t.clientY - dragPos.current.startY;
    const newX = Math.max(
      0,
      Math.min(window.innerWidth - 64, dragPos.current.x + dx),
    );
    const newY = Math.max(
      0,
      Math.min(window.innerHeight - 64, dragPos.current.y + dy),
    );
    btnRef.current.style.left = `${newX}px`;
    btnRef.current.style.top = `${newY}px`;
    btnRef.current.style.right = "auto";
    btnRef.current.style.bottom = "auto";
  }, []);

  const onTouchEnd = useCallback(() => {
    isDragging.current = false;
  }, []);

  // ── Historial persistente: al abrir Mila por primera vez se recupera la
  //    última conversación; las demás están en el botón de historial. ──────────
  const refreshConvList = useCallback(() => {
    listConversations().then(setConvList).catch(() => {});
  }, []);

  useEffect(() => {
    if (!open || bootedRef.current) return;
    bootedRef.current = true;
    listConversations()
      .then(async (list) => {
        setConvList(list);
        if (!list.length) return;
        const msgs = await loadConversationMessages(list[0].id);
        if (!msgs.length) return;
        setConvId(list[0].id);
        setMessages([greeting(), ...msgs.map(fromStored)]);
      })
      .catch((e) => console.warn("historial de Mila no disponible:", e));
  }, [open, greeting]);

  const newConversation = () => {
    setConvId(null);
    setMessages([greeting()]);
    setHistoryOpen(false);
  };

  const openConversation = async (id: string) => {
    try {
      const msgs = await loadConversationMessages(id);
      setConvId(id);
      setMessages([greeting(), ...msgs.map(fromStored)]);
      setHistoryOpen(false);
    } catch (e) {
      console.warn("no se pudo abrir la conversación:", e);
    }
  };

  const removeConversation = async (id: string) => {
    try {
      await deleteConversation(id);
      setConvList((l) => l.filter((c) => c.id !== id));
      if (id === convId) newConversation();
    } catch (e) {
      console.warn("no se pudo borrar la conversación:", e);
    }
  };

  // ── Contexto: se recarga CADA vez que se abre Mila y tras cada cambio ──────
  const refreshContext = useCallback(async () => {
    const res = await loadContext();
    setContext(res.json);
    setAgenda(res.agenda);
    setContextReady(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setContextReady(false);
    refreshContext().catch(() => {
      setContext("No se pudo cargar el contexto.");
      setContextReady(true);
    });
  }, [open, refreshContext]);

  const onChanged = useCallback(() => {
    refreshContext().catch(() => {});
  }, [refreshContext]);

  // ── Scroll al último mensaje ────────────────────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (open && !minimized) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open, minimized]);

  // ── Voz ─────────────────────────────────────────────────────────────────────
  const toggleVoice = () => {
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert("Tu navegador no soporta reconocimiento de voz.");
      return;
    }
    if (listening) {
      recognRef.current?.stop();
      setListening(false);
      return;
    }
    const recog = new SR();
    recog.lang = "es-ES";
    recog.interimResults = false;
    recog.onresult = (e: any) => {
      const text = e.results[0][0].transcript;
      setInput((prev) => prev + text);
      setListening(false);
    };
    recog.onerror = () => setListening(false);
    recog.onend = () => setListening(false);
    recog.start();
    recognRef.current = recog;
    setListening(true);
  };

  // ── Enviar mensaje ──────────────────────────────────────────────────────────
  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading || !contextReady) return;
    setInput("");

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content,
    };
    setMessages((prev) => [...prev, userMsg]);
    setStatusLabel("Mila está pensando...");
    setLoading(true);

    // Persistencia (si falla, Mila sigue funcionando sin historial)
    let cid = convId;
    try {
      if (!cid) {
        cid = await createConversation(content);
        setConvId(cid);
      }
      await appendMessage(cid, { role: "user", content });
    } catch (e) {
      console.warn("no se pudo guardar el mensaje:", e);
      cid = null;
    }

    try {
      // Sin el saludo (id "0") ni los errores: Gemini exige empezar por "user"
      const history: GeminiTurn[] = messages
        .filter((m) => m.role !== "system" && m.id !== "0" && !m.error)
        .slice(-MODEL_HISTORY_LIMIT)
        .map((m) => {
          let t = m.content;
          if (m.tourIds?.length) t += `\n<tours>${m.tourIds.join(",")}</tours>`;
          if (m.guideIds?.length)
            t += `\n<guides>${m.guideIds.join(",")}</guides>`;
          if (m.billings?.length)
            t += `\n${m.billings
              .map((b) => {
                if (b.month) {
                  return `<billing month="${b.month}"${b.guideId ? ` guide="${b.guideId}"` : ""}/>`;
                }
                const r = billingRange(b);
                return `(se mostró el extracto de facturación del ${r.from} al ${r.to}${b.guideId ? ` del guía ${b.guideId}` : ""})`;
              })
              .join("")}`;
          if (m.assigns?.length)
            t += `\n(se mostró un selector de asignación para el tour ${m.assigns
              .map((a) => a.tourId)
              .join(", ")})`;
          return {
            role: (m.role === "user" ? "user" : "model") as "user" | "model",
            parts: [{ text: t }],
          };
        });
      history.push({ role: "user", parts: [{ text: content }] });

      const reply = await callGemini(history, context);
      let parsed = parseReply(reply, agenda);
      const lookupCards: BillingRequest[] = [];

      // Consultas bajo demanda: la app las ejecuta con las reglas vigentes y
      // Mila redacta la respuesta final con los resultados (segunda llamada).
      if (parsed.lookups.length) {
        setStatusLabel("Mila está consultando los datos...");
        const results = await Promise.all(
          parsed.lookups.map((l) => runLookup(l, agenda)),
        );
        parsed.lookups.forEach((l, i) => {
          if (l.type === "billing" && !results[i].error) {
            lookupCards.push({ from: l.from, to: l.to, guideId: l.guideId });
          }
        });

        const followUp: GeminiTurn[] = [
          ...history,
          { role: "model", parts: [{ text: reply }] },
          {
            role: "user",
            parts: [
              { text: LOOKUP_RESULTS_INTRO + JSON.stringify(results) },
            ],
          },
        ];
        setStatusLabel("Mila está pensando...");
        parsed = parseReply(await callGemini(followUp, context), agenda);
      }

      const { clean, tourIds, guideIds, assigns } = parsed;
      const billings = [...parsed.billings, ...lookupCards].slice(0, 2);

      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: clean,
        tourIds: tourIds.length ? tourIds : undefined,
        guideIds: guideIds.length ? guideIds : undefined,
        assigns: assigns.length ? assigns : undefined,
        billings: billings.length ? billings : undefined,
      };
      setMessages((prev) => [...prev, botMsg]);
      if (cid) {
        appendMessage(cid, {
          role: "assistant",
          content: clean,
          payload: toPayload(botMsg),
        })
          .then(refreshConvList)
          .catch((e) => console.warn("no se pudo guardar la respuesta:", e));
      }
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: `Error al contactar con Gemini: ${e.message}`,
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const showQuickChips = messages.length <= 1 && !loading;

  // ─── RENDER ─────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Botón flotante ── */}
      <button
        ref={btnRef}
        onClick={() => {
          if (!isDragging.current) {
            setOpen(true);
            setMinimized(false);
          }
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        className={[
          "fixed z-50 w-16 h-16 rounded-full",
          "bg-gradient-to-br from-indigo-500 via-purple-500 to-fuchsia-500",
          "shadow-[0_8px_30px_rgba(139,92,246,0.45)]",
          "text-white flex items-center justify-center",
          "hover:scale-105 active:scale-95 transition-all duration-300",
          "ring-4 ring-white/10",
          "bottom-20 right-4 lg:bottom-6 lg:right-6",
          open ? "opacity-0 pointer-events-none" : "opacity-100",
        ].join(" ")}
        style={{ touchAction: "none" }}
        title="Mila · Consultora IA"
      >
        <Sparkles size={26} className="drop-shadow" />
      </button>

      {/* ── Panel de Mila ── */}
      {open && (
        <div
          className={[
            "fixed z-50 flex flex-col overflow-hidden",
            "bg-base-100 border border-base-content/10 shadow-2xl",
            "backdrop-blur-xl",
            fullscreen
              ? "inset-0 rounded-none"
              : [
                  "inset-0 rounded-none",
                  "lg:inset-auto lg:bottom-6 lg:right-6",
                  "lg:w-[400px] lg:h-[640px] lg:rounded-3xl",
                ].join(" "),
            minimized ? "h-14 lg:h-14" : "",
            "transition-all duration-200",
          ].join(" ")}
        >
          {/* Header */}
          <div className="flex items-center gap-3 px-4 h-14 shrink-0 bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 text-white">
            <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="flex flex-col flex-1 min-w-0">
              <span className="text-sm font-bold leading-none">Mila</span>
              <span className="text-[10px] text-white/70 mt-0.5">
                Consultora IA · TourManager
              </span>
            </div>
            <button
              onClick={() => {
                refreshConvList();
                setHistoryOpen((v) => !v);
              }}
              className="btn btn-ghost btn-circle btn-xs text-white/70 hover:text-white hover:bg-white/10"
              title="Historial"
              aria-label="Historial de conversaciones"
            >
              <History size={14} />
            </button>
            <button
              onClick={newConversation}
              className="btn btn-ghost btn-circle btn-xs text-white/70 hover:text-white hover:bg-white/10"
              title="Nueva conversación"
              aria-label="Nueva conversación"
            >
              <Plus size={14} />
            </button>
            <button
              onClick={() => setFullscreen((f) => !f)}
              className="hidden lg:flex btn btn-ghost btn-circle btn-xs text-white/70 hover:text-white hover:bg-white/10"
              title={fullscreen ? "Restaurar" : "Pantalla completa"}
            >
              {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button
              onClick={() => setMinimized(!minimized)}
              className="btn btn-ghost btn-circle btn-xs text-white/70 hover:text-white hover:bg-white/10"
            >
              <Minus size={14} />
            </button>
            <button
              onClick={() => {
                setOpen(false);
                setHistoryOpen(false);
              }}
              className="btn btn-ghost btn-circle btn-xs text-white/70 hover:text-white hover:bg-white/10"
            >
              <X size={14} />
            </button>
          </div>

          {!minimized && (
            <>
              {/* Mensajes */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-3 flex flex-col gap-3">
                {messages.map((msg) => {
                  const cards = (msg.tourIds ?? [])
                    .map((id) => eventsById.get(id))
                    .filter((e): e is CalendarEvent => !!e);
                  const guideCards = (msg.guideIds ?? [])
                    .map((id) => guidesById.get(id))
                    .filter((g): g is GuideInfo => !!g);

                  return (
                    <div
                      key={msg.id}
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
                            <TourCard
                              key={e.id}
                              event={e}
                              onChanged={onChanged}
                            />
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
                })}

                {loading && (
                  <div className="flex items-start">
                    <div className="bg-base-200 rounded-2xl rounded-bl-sm px-3 py-2 flex items-center gap-2">
                      <Loader2
                        size={14}
                        className="animate-spin text-indigo-500"
                      />
                      <span className="text-xs opacity-50">{statusLabel}</span>
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {/* Sugerencias rápidas */}
              {showQuickChips && (
                <div className="flex flex-wrap gap-2 px-4 pb-2 shrink-0">
                  {QUICK_SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => send(q)}
                      disabled={!contextReady}
                      className="text-xs px-3 py-1.5 rounded-full bg-gradient-to-r from-indigo-500/10 to-fuchsia-500/10 border border-indigo-500/20 text-indigo-500 hover:from-indigo-500/20 hover:to-fuchsia-500/20 transition-colors disabled:opacity-40"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {/* Input */}
              <div className="px-3 pb-3 pt-2 border-t border-base-content/5 flex gap-2 items-center shrink-0">
                <button
                  onClick={toggleVoice}
                  className={[
                    "btn btn-circle btn-sm shrink-0 border-none",
                    listening
                      ? "bg-error/20 text-error animate-pulse"
                      : "bg-base-200 text-base-content/40 hover:text-base-content",
                  ].join(" ")}
                  title={listening ? "Detener grabación" : "Hablar"}
                >
                  {listening ? <MicOff size={15} /> : <Mic size={15} />}
                </button>

                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder={
                    contextReady
                      ? "Escribe o habla con Mila..."
                      : "Cargando agenda..."
                  }
                  className="flex-1 min-w-0 bg-base-200 text-base-content text-sm rounded-full px-4 py-2.5 outline-none border border-base-content/5 focus:border-indigo-400/40 placeholder:opacity-30 transition-colors"
                />

                <button
                  onClick={() => send()}
                  disabled={!input.trim() || loading || !contextReady}
                  className="btn btn-circle btn-sm bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white border-none hover:opacity-90 disabled:opacity-30 shrink-0"
                >
                  <Send size={14} />
                </button>
              </div>

              {historyOpen && (
                <div className="absolute inset-x-0 bottom-0 top-14 z-20 bg-base-100 flex flex-col">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-base-content/10">
                    <span className="text-sm font-bold">Historial</span>
                    <button
                      onClick={newConversation}
                      className="btn btn-xs btn-neutral gap-1"
                    >
                      <Plus size={12} /> Nueva
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto p-2 flex flex-col gap-1">
                    {convList.length === 0 && (
                      <p className="text-xs opacity-50 text-center py-10">
                        Aún no hay conversaciones guardadas.
                      </p>
                    )}
                    {convList.map((c) => (
                      <div
                        key={c.id}
                        className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 cursor-pointer hover:bg-base-200 ${c.id === convId ? "bg-base-200" : ""}`}
                        onClick={() => openConversation(c.id)}
                      >
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium truncate">{c.title}</span>
                          <span className="block text-[10px] opacity-50">{relDay(c.updated_at)}</span>
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeConversation(c.id);
                          }}
                          className="btn btn-ghost btn-circle btn-xs opacity-60 hover:opacity-100"
                          aria-label="Borrar conversación"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

    </>
  );
}