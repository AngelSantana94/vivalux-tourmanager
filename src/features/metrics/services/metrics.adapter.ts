import { supabase } from "../../../lib/supabaseClient";

// ─── TIPOS ────────────────────────────────────────────────────────────────────
export interface MetricsViewer {
  isAdmin: boolean;
  guideId: string | null;
}

export interface CountRow {
  key: string;
  name: string;
  tours: number;
}

// Fila de ranking de guías: además del total, cuántos tours hizo en cada puesto.
export interface GuideCountRow extends CountRow {
  photoUrl: string | null; // foto de perfil (null = se muestra la inicial)
  lead: number;
  backup1: number;
  backup2: number;
  backup3: number;
}

export interface SeriesInfo {
  key: string;
  name: string;
}

export interface MonthBucket {
  month: number; // 0-11
  total: number;
  segments: CountRow[]; // tours de ese mes por operador
}

export interface MonthlyData {
  series: SeriesInfo[]; // operadores (top + "Otros"), define colores y leyenda
  months: MonthBucket[]; // siempre 12
}

export interface AdminMetrics {
  year: number;
  totalTours: number;
  providersTotal: number; // todos los proveedores de la BD
  operatorsTotal: number; // todos los operadores de la BD
  providersWithTours: number;
  operatorsWithTours: number;
  byProvider: CountRow[];
  byOperator: CountRow[];
  monthly: MonthlyData;
  byGuide: GuideCountRow[]; // ranking de guías del año, de mayor a menor
  byGuideByMonth: GuideCountRow[][]; // 12 posiciones (0-11), una por mes
  guidesTotal: number;
}

export interface GuideProfile {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  photoUrl: string | null;
}

// Detalle de un mes concreto para un guía.
export interface GuideMonthDetail {
  total: number;
  asLead: number;
  asBackup: number;
  byProvider: CountRow[];
  byOperator: CountRow[];
}

export interface GuideMetrics {
  year: number;
  profile: GuideProfile;
  totalTours: number;
  asLead: number;
  asBackup: number;
  thisMonth: number | null; // null si el año consultado no es el actual
  bestMonth: { month: number; tours: number } | null;
  monthly: MonthlyData;
  byProvider: CountRow[];
  byOperator: CountRow[];
  byMonth: GuideMonthDetail[]; // 12 posiciones (0-11)
}

interface NamedRef {
  id: string;
  name: string;
}

interface DoneTourRow {
  id: string;
  date: string;
  status: string | null;
  guide_lead_id: string | null;
  backup_1_id: string | null;
  backup_2_id: string | null;
  backup_3_id: string | null;
  provider: NamedRef | null;
  tour_operator: NamedRef | null;
}

const NO_PROVIDER = "Sin proveedor";
const NO_OPERATOR = "Sin operador";
const NO_GUIDE_NAME = "Guía sin nombre";
const MAX_SERIES = 6; // operadores distintos en el gráfico mensual; el resto => "Otros"
const PAGE_SIZE = 1000;

const DONE_TOURS_SELECT = `
  id, date, status, guide_lead_id, backup_1_id, backup_2_id, backup_3_id,
  provider:providers!tours_provider_id_fkey ( id, name ),
  tour_operator:tour_operators!tours_tour_operator_id_fkey ( id, name )
`;

// ─── QUIÉN MIRA ───────────────────────────────────────────────────────────────
export async function fetchMetricsViewer(): Promise<MetricsViewer> {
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

// ─── TOURS "HECHOS" DE UN AÑO ─────────────────────────────────────────────────
// REGLA ÚNICA de "tour hecho":
//   · no está cancelado, y
//   · su fecha ya pasó, o ya está finalizado (completed_at) aunque sea de hoy.
// La RLS decide qué filas ve cada cuenta.
async function fetchDoneToursRange(
  fromISO: string,
  toExclusiveISO: string,
): Promise<DoneTourRow[]> {
  const today = new Date().toLocaleDateString("sv-SE");
  const rows: DoneTourRow[] = [];
  for (let from = 0;; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("tours")
      .select(DONE_TOURS_SELECT)
      .gte("date", fromISO)
      .lt("date", toExclusiveISO)
      .or(`date.lt.${today},completed_at.not.is.null`)
      .order("date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`Error obteniendo tours: ${error.message}`);
    const page = (data as unknown as DoneTourRow[]) ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows.filter((r) => r.status !== "Cancelado");
}

const fetchDoneTours = (year: number) =>
  fetchDoneToursRange(`${year}-01-01`, `${year + 1}-01-01`);

// ¿Participa este guía en el tour, en cualquier puesto (lead o back-up 1-3)?
const involvesGuide = (t: DoneTourRow, guideId: string) =>
  t.guide_lead_id === guideId ||
  t.backup_1_id === guideId ||
  t.backup_2_id === guideId ||
  t.backup_3_id === guideId;

export interface GuideMonthStats {
  total: number;
  asLead: number;
  asBackup: number;
}

export async function fetchGuideMonthStats(
  guideId: string,
  year: number,
  month: number, // month: 0-11
): Promise<GuideMonthStats> {
  const pad = (n: number) => String(n).padStart(2, "0");
  const from = `${year}-${pad(month + 1)}-01`;
  const next = month === 11
    ? `${year + 1}-01-01`
    : `${year}-${pad(month + 2)}-01`;
  const rows = await fetchDoneToursRange(from, next);
  const mine = rows.filter((t) => involvesGuide(t, guideId));
  const asLead = mine.filter((t) => t.guide_lead_id === guideId).length;
  return { total: mine.length, asLead, asBackup: mine.length - asLead };
}

// ─── AGREGADOS ────────────────────────────────────────────────────────────────
function sortRows<T extends CountRow>(rows: T[]): T[] {
  return rows.sort(
    (a, b) => b.tours - a.tours || a.name.localeCompare(b.name, "es"),
  );
}

function countByRef(
  rows: DoneTourRow[],
  pick: (row: DoneTourRow) => NamedRef | null,
  emptyLabel: string,
): CountRow[] {
  const map = new Map<string, CountRow>();
  for (const row of rows) {
    const ref = pick(row);
    const key = ref?.id ?? "none";
    const entry = map.get(key) ??
      { key, name: ref?.name ?? emptyLabel, tours: 0 };
    entry.tours += 1;
    map.set(key, entry);
  }
  return sortRows([...map.values()]);
}

const monthOf = (date: string) =>
  Math.max(0, Math.min(11, parseInt(date.slice(5, 7), 10) - 1));

// Tours por mes, apilados por operador (top N + "Otros").
function buildMonthly(rows: DoneTourRow[]): MonthlyData {
  const ranked = countByRef(rows, (t) => t.tour_operator, NO_OPERATOR);
  const top = ranked.slice(0, MAX_SERIES);
  const topKeys = new Set(top.map((r) => r.key));
  const series: SeriesInfo[] = top.map((r) => ({ key: r.key, name: r.name }));
  if (ranked.length > MAX_SERIES) {
    series.push({ key: "__others", name: "Otros" });
  }

  const perMonth: Record<string, number>[] = Array.from(
    { length: 12 },
    () => ({}),
  );
  for (const row of rows) {
    const rawKey = row.tour_operator?.id ?? "none";
    const key = topKeys.has(rawKey) ? rawKey : "__others";
    const bucket = perMonth[monthOf(row.date)];
    bucket[key] = (bucket[key] ?? 0) + 1;
  }

  const months: MonthBucket[] = perMonth.map((bucket, month) => {
    const segments = series
      .filter((s) => (bucket[s.key] ?? 0) > 0)
      .map((s) => ({ key: s.key, name: s.name, tours: bucket[s.key] }));
    return {
      month,
      total: segments.reduce((n, s) => n + s.tours, 0),
      segments,
    };
  });

  return { series, months };
}

// Ranking de guías con desglose por puesto. Un tour cuenta una sola vez por
// guía (si apareciera en varios puestos, se queda con el más alto).
function countByGuide(
  rows: DoneTourRow[],
  guides: Map<string, GuideProfile>,
): GuideCountRow[] {
  const perGuide = new Map<string, GuideCountRow>();
  for (const t of rows) {
    const slots: [string | null, "lead" | "backup1" | "backup2" | "backup3"][] =
      [
        [t.guide_lead_id, "lead"],
        [t.backup_1_id, "backup1"],
        [t.backup_2_id, "backup2"],
        [t.backup_3_id, "backup3"],
      ];
    const seen = new Set<string>();
    for (const [id, slot] of slots) {
      if (!id || seen.has(id) || !guides.has(id)) continue;
      seen.add(id);
      const entry = perGuide.get(id) ?? {
        key: id,
        name: guides.get(id)!.name,
        photoUrl: guides.get(id)!.photoUrl,
        tours: 0,
        lead: 0,
        backup1: 0,
        backup2: 0,
        backup3: 0,
      };
      entry.tours += 1;
      entry[slot] += 1;
      perGuide.set(id, entry);
    }
  }
  return sortRows([...perGuide.values()]);
}

// ─── GUÍAS ────────────────────────────────────────────────────────────────────
// Se lee con select("*") y se mapean varios nombres de columna posibles para no
// romper si tu tabla usa full_name / avatar_url / photo_url, etc.
// La foto real vive en profiles.avatar_url (guides.user_id -> profiles.id);
// si no hay, se prueban las columnas de la propia tabla guides.
function toProfile(
  row: Record<string, unknown>,
  profilePhoto: string | null,
): GuideProfile {
  const str = (...keys: string[]) => {
    for (const k of keys) {
      const v = row[k];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return null;
  };
  return {
    id: String(row.id),
    name: str("name", "full_name", "display_name") ?? NO_GUIDE_NAME,
    email: str("email"),
    phone: str("phone", "telephone", "mobile"),
    photoUrl: profilePhoto?.trim() ||
      str("avatar_url", "photo_url", "image_url", "photo"),
  };
}

// Perfiles activos: profiles.id -> avatar_url (null si no tiene foto).
async function fetchActiveProfiles(): Promise<Map<string, string | null>> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, avatar_url")
    .eq("is_active", true);
  if (error) throw new Error(`Error leyendo perfiles: ${error.message}`);
  const map = new Map<string, string | null>();
  for (
    const p of (data ?? []) as { id: string; avatar_url: string | null }[]
  ) {
    map.set(p.id, p.avatar_url ?? null);
  }
  return map;
}

async function fetchGuideProfiles(): Promise<Map<string, GuideProfile>> {
  const [activeProfiles, guidesRes] = await Promise.all([
    fetchActiveProfiles(),
    supabase.from("guides").select("*"),
  ]);
  if (guidesRes.error) {
    console.warn("No se pudieron leer los guías:", guidesRes.error.message);
    return new Map();
  }
  const map = new Map<string, GuideProfile>();
  for (const row of (guidesRes.data as Record<string, unknown>[]) ?? []) {
    // Solo guías vinculados a un perfil activo
    if (typeof row.user_id !== "string" || !activeProfiles.has(row.user_id)) {
      continue;
    }
    const p = toProfile(row, activeProfiles.get(row.user_id) ?? null);
    map.set(p.id, p);
  }
  return map;
}

async function countTable(
  table: "providers" | "tour_operators",
): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true });
  if (error) throw new Error(`Error contando ${table}: ${error.message}`);
  return count ?? 0;
}

// ─── PANEL GENERAL (admin) ────────────────────────────────────────────────────
export async function fetchAdminMetrics(year: number): Promise<AdminMetrics> {
  const [tours, providersTotal, operatorsTotal, guides] = await Promise.all([
    fetchDoneTours(year),
    countTable("providers"),
    countTable("tour_operators"),
    fetchGuideProfiles(),
  ]);

  const byProvider = countByRef(tours, (t) => t.provider, NO_PROVIDER);
  const byOperator = countByRef(tours, (t) => t.tour_operator, NO_OPERATOR);

  const byGuide = countByGuide(tours, guides);
  const byGuideByMonth = Array.from(
    { length: 12 },
    (_, m) =>
      countByGuide(tours.filter((t) => monthOf(t.date) === m), guides),
  );

  return {
    year,
    totalTours: tours.length,
    guidesTotal: guides.size,
    providersTotal,
    operatorsTotal,
    providersWithTours: byProvider.filter((r) => r.key !== "none").length,
    operatorsWithTours: byOperator.filter((r) => r.key !== "none").length,
    byProvider,
    byOperator,
    monthly: buildMonthly(tours),
    byGuide,
    byGuideByMonth,
  };
}

// ─── PANEL DEL GUÍA ───────────────────────────────────────────────────────────
export async function fetchGuideMetrics(
  guideId: string,
  year: number,
): Promise<GuideMetrics> {
  const [all, guides] = await Promise.all([
    fetchDoneTours(year),
    fetchGuideProfiles(),
  ]);

  const mine = all.filter((t) => involvesGuide(t, guideId));
  const asLead = mine.filter((t) => t.guide_lead_id === guideId).length;

  // Detalle de cada mes (para que el panel del guía trabaje solo por mes).
  const byMonth: GuideMonthDetail[] = Array.from({ length: 12 }, (_, m) => {
    const rows = mine.filter((t) => monthOf(t.date) === m);
    const lead = rows.filter((t) => t.guide_lead_id === guideId).length;
    return {
      total: rows.length,
      asLead: lead,
      asBackup: rows.length - lead,
      byProvider: countByRef(rows, (t) => t.provider, NO_PROVIDER),
      byOperator: countByRef(rows, (t) => t.tour_operator, NO_OPERATOR),
    };
  });

  const monthly = buildMonthly(mine);
  const nowDate = new Date();
  const thisMonth = year === nowDate.getFullYear()
    ? monthly.months[nowDate.getMonth()].total
    : null;
  const best = monthly.months.reduce((a, b) => (b.total > a.total ? b : a));

  return {
    year,
    profile: guides.get(guideId) ?? {
      id: guideId,
      name: NO_GUIDE_NAME,
      email: null,
      phone: null,
      photoUrl: null,
    },
    totalTours: mine.length,
    asLead,
    asBackup: mine.length - asLead,
    thisMonth,
    bestMonth: best.total > 0 ? { month: best.month, tours: best.total } : null,
    monthly,
    byProvider: countByRef(mine, (t) => t.provider, NO_PROVIDER),
    byOperator: countByRef(mine, (t) => t.tour_operator, NO_OPERATOR),
    byMonth,
  };
}