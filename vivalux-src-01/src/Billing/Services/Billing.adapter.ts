import { supabase } from "../../lib/supabaseClient";

// ─── TIPOS ────────────────────────────────────────────────────────────────────
export interface BillingViewer {
  isAdmin: boolean;
  guideId: string | null;
}

export interface BillingGuideRef {
  id: string;
  /** null si no se pudo resolver (p. ej. la RLS no deja ver a ese guía). */
  name: string | null;
}

export type BillingPeriod = "AM" | "PM" | "NT" | "FULLDAY";

/** Tarifa fijada a mano para un guía (clave natural: los id cambian al guardar tarifas). */
export interface RateOverride {
  product: string;
  city: string | null;
  tourType: string | null;
  invoiced: boolean;
}

/** Ajustes de facturación de un guía en un tour (tabla tour_guide_billing). */
export interface GuideBillingSetting {
  /** 'all' o clave canónica de ciudad ('gante', 'brujas'...). */
  scope: string;
  rateOverride: RateOverride | null;
}

export interface BillingTour {
  id: string;
  date: string; // YYYY-MM-DD
  /** Franja del día. Dos tours de un guía el mismo día y franja se cobran una vez. */
  period: BillingPeriod;
  serviceId: string | null;
  tourType: string | null;
  /** "Brugge" = una ciudad; "Gante + Brujas" = dos. Decide la tarifa. */
  city: string | null;
  /** Observaciones del tour: ahí suele decir si se factura o es en efectivo. */
  notes: string | null;
  /** Texto libre "Visita o Tour" (a veces trae la forma de cobro). */
  visit: string | null;
  /** Columna "Facturar" de la agenda (tours.to_invoice). */
  toInvoice: string | null;
  status: string | null;
  /** Finalizado por el guía (status Finalizado o completed_at). */
  completed: boolean;
  leadId: string | null;
  leadName: string | null;
  /** Back-ups asignados (sin repetir y sin incluir al lead). También cobran. */
  backups: BillingGuideRef[];
  providerId: string | null;
  providerName: string | null;
  operatorName: string | null;
  operatorId: string | null;
  /**
   * Ajustes por guía (alcance de ciudad / tarifa manual) en FULLDAY multiciudad.
   * Clave = id del guía. Vacío o ausente = todo por defecto.
   */
  guideBilling?: Record<string, GuideBillingSetting>;
}

interface NamedRef {
  id: string;
  name: string;
}

interface BillingTourRow {
  id: string;
  date: string;
  period: string | null;
  service_id: string | null;
  tour_type: string | null;
  city: string | null;
  notes: string | null;
  visita_o_tour: string | null;
  to_invoice: string | null;
  status: string | null;
  completed_at: string | null;
  guide_lead_id: string | null;
  backup_1_id: string | null;
  backup_2_id: string | null;
  backup_3_id: string | null;
  guide_lead: NamedRef | null;
  provider: NamedRef | null;
  tour_operator: NamedRef | null;
}

// Supabase devuelve máximo 1000 filas por petición: se pagina.
const PAGE_SIZE = 1000;

// tour_guide_billing todavía no está en los tipos generados de Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

type UntypedRpc = (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;

// Mismos joins (misma sintaxis de FK) que ya usa el adapter del calendario.
// Los back-ups se piden como columnas simples y sus nombres se resuelven aparte
// (ver fetchGuideNames) para no depender del nombre de sus claves foráneas.
const BILLING_TOURS_SELECT = `
  id, date, period, service_id, tour_type, city, notes, visita_o_tour, to_invoice, status,
  completed_at,
  guide_lead_id, backup_1_id, backup_2_id, backup_3_id,
  guide_lead:guides!tours_guide_lead_id_fkey ( id, name ),
  provider:providers!tours_provider_id_fkey ( id, name ),
  tour_operator:tour_operators!tours_tour_operator_id_fkey ( id, name )
`;

// ─── QUIÉN MIRA ───────────────────────────────────────────────────────────────
export async function fetchBillingViewer(): Promise<BillingViewer> {
  const [adminRes, guideRes] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.rpc("current_guide_id"),
  ]);
  if (adminRes.error) {
    throw new Error(`Error comprobando permisos: ${adminRes.error.message}`);
  }
  if (guideRes.error) {
    throw new Error(
      `Error obteniendo tu perfil de guía: ${guideRes.error.message}`,
    );
  }
  return {
    isAdmin: adminRes.data === true,
    guideId: (guideRes.data as string | null) ?? null,
  };
}

// ─── LISTA DE GUÍAS (selector de la admin) ────────────────────────────────────
export interface BillingGuideOption {
  id: string;
  name: string;
}

export async function fetchBillingGuides(): Promise<BillingGuideOption[]> {
  const { data, error } = await supabase.from("guides").select("id, name");

  if (error) throw new Error(`Error obteniendo guías: ${error.message}`);

  return ((data ?? []) as { id: string; name: string | null }[])
    .filter((g): g is BillingGuideOption => !!g.name)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

// ─── NOMBRES DE GUÍAS ─────────────────────────────────────────────────────────
// Solo sirve para mostrar a los back-ups: si falla (o la RLS no deja ver a
// otros guías) no se rompe la facturación, simplemente quedan sin nombre.
async function fetchGuideNames(ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();

  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("guides")
      .select("id, name")
      .in("id", ids.slice(i, i + 100));

    if (error) {
      console.warn("No se pudieron resolver los nombres de back-ups:", error);
      continue;
    }

    for (const g of (data ?? []) as { id: string; name: string }[]) {
      names.set(g.id, g.name);
    }
  }

  return names;
}

// Back-ups de una fila: sin huecos, sin repetidos y sin el propio lead.
function backupIdsOf(row: BillingTourRow): string[] {
  const ids = new Set<string>();
  for (const id of [row.backup_1_id, row.backup_2_id, row.backup_3_id]) {
    if (id && id !== row.guide_lead_id) ids.add(id);
  }
  return [...ids];
}

// ─── AJUSTES DE FACTURACIÓN POR GUÍA (tour_guide_billing) ─────────────────────
interface GuideBillingRow {
  tour_id: string;
  guide_id: string;
  scope: string;
  rate_product: string | null;
  rate_city: string | null;
  rate_tour_type: string | null;
  rate_invoiced: boolean | null;
}

// Si esta lectura fallara y se siguiera adelante, los guías con alcance de una
// ciudad cobrarían el FULLDAY completo sin que nadie lo notara. Por eso se
// lanza el error en vez de ignorarlo.
async function fetchGuideBilling(
  tourIds: string[],
): Promise<Map<string, Record<string, GuideBillingSetting>>> {
  const byTour = new Map<string, Record<string, GuideBillingSetting>>();

  for (let i = 0; i < tourIds.length; i += 100) {
    const { data, error } = await db
      .from("tour_guide_billing")
      .select(
        "tour_id, guide_id, scope, rate_product, rate_city, rate_tour_type, rate_invoiced",
      )
      .in("tour_id", tourIds.slice(i, i + 100));

    if (error) {
      throw new Error(
        `Error obteniendo ajustes de facturación: ${error.message}`,
      );
    }

    for (const r of (data ?? []) as GuideBillingRow[]) {
      const map = byTour.get(r.tour_id) ?? {};
      map[r.guide_id] = {
        scope: r.scope || "all",
        rateOverride: r.rate_product !== null && r.rate_invoiced !== null
          ? {
            product: r.rate_product,
            city: r.rate_city,
            tourType: r.rate_tour_type,
            invoiced: r.rate_invoiced,
          }
          : null,
      };
      byTour.set(r.tour_id, map);
    }
  }

  return byTour;
}

// ─── FILAS → BillingTour ──────────────────────────────────────────────────────
async function rowsToBillingTours(
  rows: BillingTourRow[],
): Promise<BillingTour[]> {
  const backupIds = new Set<string>();
  for (const row of rows) {
    for (const id of backupIdsOf(row)) backupIds.add(id);
  }

  const [names, settings] = await Promise.all([
    backupIds.size
      ? fetchGuideNames([...backupIds])
      : Promise.resolve(new Map<string, string>()),
    rows.length ? fetchGuideBilling(rows.map((r) => r.id)) : Promise.resolve(
      new Map<string, Record<string, GuideBillingSetting>>(),
    ),
  ]);

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    period: r.period === "AM" || r.period === "PM" || r.period === "FULLDAY"
      ? r.period
      : "NT",
    serviceId: r.service_id,
    tourType: r.tour_type,
    city: r.city,
    notes: r.notes,
    visit: r.visita_o_tour,
    toInvoice: r.to_invoice,
    status: r.status,
    completed: r.status === "Finalizado" || r.completed_at != null,
    leadId: r.guide_lead_id,
    leadName: r.guide_lead?.name ?? null,
    backups: backupIdsOf(r).map((id) => ({
      id,
      name: names.get(id) ?? null,
    })),
    providerId: r.provider?.id ?? null,
    providerName: r.provider?.name ?? null,
    operatorId: r.tour_operator?.id ?? null,
    operatorName: r.tour_operator?.name ?? null,
    guideBilling: settings.get(r.id),
  }));
}

// ─── TOURS REALIZADOS DE UN MES ───────────────────────────────────────────────
// Misma regla de "tour hecho" que Metrics.adapter (si cambia una, cambia la
// otra): no cancelado, y con fecha ya pasada o ya finalizado (completed_at).
// La RLS decide qué filas ve cada cuenta: un guía solo recibe sus tours.
// `month` = "YYYY-MM".
export async function fetchMonthTours(month: string): Promise<BillingTour[]> {
  const [year, mon] = month.split("-").map(Number);
  const lastDay = new Date(year, mon, 0).getDate();
  const from = `${month}-01`;
  const to = `${month}-${String(lastDay).padStart(2, "0")}`;
  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD en hora local

  const rows: BillingTourRow[] = [];

  for (let start = 0;; start += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tours")
      .select(BILLING_TOURS_SELECT)
      .gte("date", from)
      .lte("date", to)
      .or(`date.lt.${today},completed_at.not.is.null`)
      .order("date", { ascending: true })
      .order("id", { ascending: true }) // desempate estable para la paginación
      .range(start, start + PAGE_SIZE - 1);

    if (error) throw new Error(`Error obteniendo tours: ${error.message}`);

    const page = (data as unknown as BillingTourRow[]) ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  return rowsToBillingTours(rows.filter((r) => r.status !== "Cancelado"));
}

// ─── TOURS DE UN DÍA (vista previa en la ficha del tour) ──────────────────────
// Igual que fetchMonthTours pero de UNA fecha y SIN el filtro "tour hecho", para
// que la admin pueda ver la facturación también de tours futuros. Se pasa por
// buildMonthBilling con todos los tours del día, así que "un cobro por guía,
// día y franja" se calcula igual que en Facturación.
export async function fetchDayBillingTours(
  date: string,
): Promise<BillingTour[]> {
  const { data, error } = await supabase
    .from("tours")
    .select(BILLING_TOURS_SELECT)
    .eq("date", date)
    .order("id", { ascending: true });

  if (error) throw new Error(`Error obteniendo tours: ${error.message}`);

  const rows = ((data as unknown as BillingTourRow[]) ?? []).filter(
    (r) => r.status !== "Cancelado",
  );
  return rowsToBillingTours(rows);
}

// ─── GUARDAR AJUSTES DE UN GUÍA (solo admin; lo comprueba la RPC) ─────────────
// scope = 'all' o clave de ciudad. override = tarifa manual o null.
// Con scope 'all' y sin override la RPC borra la fila (todo por defecto).
export async function setGuideBilling(
  tourId: string,
  guideId: string,
  scope: string,
  override: RateOverride | null,
): Promise<void> {
  const { error } = await rpc("admin_set_guide_billing", {
    p_tour_id: tourId,
    p_guide_id: guideId,
    p_scope: scope,
    p_rate_product: override?.product ?? null,
    p_rate_city: override?.city ?? null,
    p_rate_tour_type: override?.tourType ?? null,
    p_rate_invoiced: override?.invoiced ?? null,
  });
  if (error) throw new Error(error.message);
}

