import { supabase } from "../../lib/supabaseClient";
import { getRadioRate } from "../BillingRules";

// Cobros extra de facturación, leídos APARTE de los tours:
//   · Radios alquiladas  → tabla tour_radios (ya existente).
//   · Cobros a mano      → tabla billing_extras (ver billing_extras.sql).
// Nada de esto toca buildMonthBilling ni la regla de "un cobro por franja".
// Si algo falla al leer, NO se rompe la facturación: se devuelve `failed`.

// billing_extras aún no está en los tipos generados de Supabase. Cuando los
// regeneres, puedes usar `supabase` directamente y borrar este cast.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

// get_guide_month_radios todavía no está en los tipos generados de Supabase.
type UntypedRpc = (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;

// ─── TIPOS ────────────────────────────────────────────────────────────────────
export type ExtraKind = "radio" | "tour" | "external";
export type ExtraPayment = "cash" | "invoice";

export interface BillingExtra {
  id: string;
  /** tour_radios = automático (no se borra aquí) · manual = billing_extras. */
  source: "tour_radios" | "manual";
  kind: ExtraKind;
  /** YYYY-MM-DD */
  date: string;
  concept: string;
  /** Segunda línea (tipo de tour y ciudad en las radios). */
  detail: string | null;
  serviceId: string | null;
  quantity: number | null;
  providerName: string | null;
  operatorName: string | null;
  payment: ExtraPayment;
  /** Lo que recibe el guía. */
  guide: number;
  /** Lo que entrega a la coordinación (null = nada / no se muestra). */
  commission: number | null;
  notes: string | null;
  deletable: boolean;
  /** Solo radios automáticas: id de la fila de tour_radios. */
  radioId: string | null;
  /** Comisión de la radio ya cobrada por la coordinación. */
  commissionPaid: boolean;
}

export interface BillingExtrasResult {
  items: BillingExtra[];
  /** true = alguna de las dos lecturas falló (se avisa, pero no se rompe nada). */
  failed: boolean;
}

export interface NewBillingExtra {
  guideId: string;
  kind: ExtraKind;
  date: string;
  concept: string;
  quantity: number | null;
  providerId: string | null;
  providerName: string | null;
  operatorId: string | null;
  operatorName: string | null;
  payment: ExtraPayment;
  amount: number;
  commission: number | null;
  notes: string | null;
}

export interface BillingDirectory {
  providers: { id: string; name: string }[];
  operators: { id: string; name: string; providerId: string | null }[];
}

interface NamedRef {
  id: string;
  name: string;
}

interface RadioRow {
  id: string;
  quantity: number;
  commission_paid_at: string | null;
  payment: "cash" | "invoice";
  tour: {
    id: string;
    date: string;
    status: string | null;
    completed_at: string | null;
    service_id: string | null;
    tour_type: string | null;
    city: string | null;
    provider: NamedRef | null;
    tour_operator: NamedRef | null;
  } | null;
}

interface ExtraRow {
  id: string;
  date: string;
  kind: ExtraKind;
  concept: string;
  quantity: number | null;
  provider_name: string | null;
  operator_name: string | null;
  payment: ExtraPayment;
  amount: number | string;
  commission: number | string | null;
  notes: string | null;
}

// ─── AYUDAS ───────────────────────────────────────────────────────────────────
function monthRange(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const lastDay = new Date(year, mon, 0).getDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ─── RADIOS (tour_radios) ─────────────────────────────────────────────────────
// Misma regla de "tour hecho" que el resto de facturación: no cancelado, y con
// fecha ya pasada o ya finalizado.
//
// Se leen con la función get_guide_month_radios (SECURITY DEFINER) y no con un
// join directo a `tours`: un guía solo puede leer los tours en los que está
// asignado, y las radios que prestó para un tour ajeno se perdían por el
// !inner. La función devuelve solo los datos del tour que hacen falta aquí y
// comprueba que quien pregunta es admin o el propio guía.
async function loadRadios(
  month: string,
  guideId: string,
): Promise<BillingExtra[]> {
  const { from, to } = monthRange(month);
  const today = new Date().toLocaleDateString("sv-SE");

  const { data, error } = await rpc("get_guide_month_radios", {
    p_guide_id: guideId,
    p_from: from,
    p_to: to,
  });

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as RadioRow[];
  const out: BillingExtra[] = [];

  for (const r of rows) {
    const t = r.tour;
    if (!t || r.quantity <= 0) continue;
    // El filtro de fechas del servidor ya acota; esto es solo un seguro.
    if (t.date < from || t.date > to) continue;
    if (t.status === "Cancelado") continue;
    if (!(t.date < today || t.completed_at != null)) continue;

    // Tarifa de radio del operador: lo que se queda el guía y lo que entrega.
    // Cada radio lleva su propio tipo de cobro.
    const invoiced = r.payment === "invoice";
    const rate = getRadioRate(t.tour_operator?.id ?? null, invoiced);

    out.push({
      id: `radio-${r.id}`,
      source: "tour_radios",
      kind: "radio",
      date: t.date,
      concept: "Alquiler de radios",
      detail: [t.tour_type, t.city].filter((x): x is string =>
        !!x
      ).join(" · ") ||
        null,
      serviceId: t.service_id,
      quantity: r.quantity,
      providerName: t.provider?.name ?? null,
      operatorName: t.tour_operator?.name ?? null,
      payment: invoiced ? "invoice" : "cash",
      guide: round2(r.quantity * rate.guide),
      commission: !invoiced && rate.commission > 0
        ? round2(r.quantity * rate.commission)
        : null,
      notes: null,
      deletable: false,
      radioId: r.id,
      commissionPaid: r.commission_paid_at != null,
    });
  }

  return out;
}

// ─── COBROS A MANO (billing_extras) ───────────────────────────────────────────
async function loadManual(
  month: string,
  guideId: string,
): Promise<BillingExtra[]> {
  const { from, to } = monthRange(month);

  const { data, error } = await db
    .from("billing_extras")
    .select(
      "id, date, kind, concept, quantity, provider_name, operator_name, payment, amount, commission, notes",
    )
    .eq("guide_id", guideId)
    .gte("date", from)
    .lte("date", to)
    .order("date", { ascending: true });

  if (error) throw new Error(error.message);

  return ((data ?? []) as ExtraRow[]).map((r) => ({
    id: `extra-${r.id}`,
    source: "manual" as const,
    kind: r.kind,
    date: r.date,
    concept: r.concept,
    detail: r.notes,
    serviceId: null,
    quantity: r.quantity,
    providerName: r.provider_name,
    operatorName: r.operator_name,
    payment: r.payment,
    guide: Number(r.amount),
    commission: r.commission === null ? null : Number(r.commission),
    notes: r.notes,
    deletable: true,
    radioId: null,
    commissionPaid: false,
  }));
}

// ─── LECTURA (radios + manuales), TOLERANTE A ERRORES ─────────────────────────
export async function fetchBillingExtras(
  month: string,
  guideId: string,
): Promise<BillingExtrasResult> {
  const [radios, manual] = await Promise.all([
    loadRadios(month, guideId).then(
      (items) => ({ items, failed: false }),
      (err) => {
        console.warn("No se pudieron leer las radios de facturación:", err);
        return { items: [] as BillingExtra[], failed: true };
      },
    ),
    loadManual(month, guideId).then(
      (items) => ({ items, failed: false }),
      (err) => {
        console.warn("No se pudieron leer los cobros extra:", err);
        return { items: [] as BillingExtra[], failed: true };
      },
    ),
  ]);

  const items = [...radios.items, ...manual.items].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  return { items, failed: radios.failed || manual.failed };
}

// ─── ESCRITURA ────────────────────────────────────────────────────────────────
function friendlyError(message: string): string {
  if (
    message.includes("billing_extras") &&
    (message.includes("does not exist") || message.includes("schema cache"))
  ) {
    return "La tabla billing_extras todavía no existe en la base de datos.";
  }
  return message;
}

export async function addBillingExtra(input: NewBillingExtra): Promise<void> {
  const { error } = await db.from("billing_extras").insert({
    guide_id: input.guideId,
    kind: input.kind,
    date: input.date,
    concept: input.concept,
    quantity: input.quantity,
    provider_id: input.providerId,
    provider_name: input.providerName,
    operator_id: input.operatorId,
    operator_name: input.operatorName,
    payment: input.payment,
    amount: input.amount,
    commission: input.commission,
    notes: input.notes,
  });

  if (error) throw new Error(friendlyError(error.message));
}

export async function deleteBillingExtra(extraId: string): Promise<void> {
  // El id de la lista lleva el prefijo "extra-".
  const id = extraId.replace(/^extra-/, "");
  const { error } = await db.from("billing_extras").delete().eq("id", id);
  if (error) throw new Error(friendlyError(error.message));
}

// ─── PROVEEDORES Y OPERADORES (sugerencias del formulario) ────────────────────
// Si la RLS no deja leerlos o falla, el formulario sigue valiendo: se escribe
// el nombre a mano (proveedor / operador externo).
export async function fetchBillingDirectory(): Promise<BillingDirectory> {
  const [prov, ops] = await Promise.all([
    supabase.from("providers").select("id, name"),
    supabase.from("tour_operators").select("id, name, provider_id"),
  ]);

  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, "es");

  return {
    providers: prov.error
      ? []
      : ((prov.data ?? []) as { id: string; name: string }[]).sort(byName),
    operators: ops.error ? [] : (
      (ops.data ?? []) as {
        id: string;
        name: string;
        provider_id: string | null;
      }[]
    )
      .map((o) => ({ id: o.id, name: o.name, providerId: o.provider_id }))
      .sort(byName),
  };
}

// ─── RADIOS DE TODO EL MES (vista general de la admin) ────────────────────────
// Mismas reglas que loadRadios: tour no cancelado y con fecha pasada o ya
// finalizado. Sin filtrar por guía: lo usa solo la admin (is_admin lee todo).
export interface MonthRadio {
  id: string;
  tourId: string;
  guideId: string;
  guideName: string | null;
  quantity: number;
  payment: ExtraPayment;
}

interface MonthRadioRow {
  id: string;
  quantity: number;
  payment: "cash" | "invoice";
  tour_id: string;
  guide_id: string;
  guide: { name: string } | { name: string }[] | null;
  tour: {
    date: string;
    status: string | null;
    completed_at: string | null;
  } | null;
}

export async function fetchMonthRadios(month: string): Promise<MonthRadio[]> {
  const { from, to } = monthRange(month);
  const today = new Date().toLocaleDateString("sv-SE");
  const PAGE = 1000;
  const out: MonthRadio[] = [];

  for (let start = 0;; start += PAGE) {
    const { data, error } = await supabase
      .from("tour_radios")
      .select(
        `id, quantity, payment, tour_id, guide_id,
         guide:guides!tour_radios_guide_id_fkey ( name ),
         tour:tours!tour_radios_tour_id_fkey!inner ( date, status, completed_at )`,
      )
      .gte("tour.date", from)
      .lte("tour.date", to)
      .order("id", { ascending: true })
      .range(start, start + PAGE - 1);

    if (error) throw new Error(error.message);

    const page = (data ?? []) as unknown as MonthRadioRow[];

    for (const r of page) {
      const t = r.tour;
      if (!t || r.quantity <= 0) continue;
      if (t.status === "Cancelado") continue;
      if (!(t.date < today || t.completed_at != null)) continue;

      const g = Array.isArray(r.guide) ? r.guide[0] : r.guide;
      out.push({
        id: r.id,
        tourId: r.tour_id,
        guideId: r.guide_id,
        guideName: g?.name ?? null,
        quantity: r.quantity,
        payment: r.payment === "invoice" ? "invoice" : "cash",
      });
    }

    if (page.length < PAGE) break;
  }

  return out;
}