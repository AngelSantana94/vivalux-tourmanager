import { supabase } from "../../Calendars/Services/Supabase.adapter";

// ─── TIPOS ────────────────────────────────────────────────────────────────────
export type DirectoryKind = "provider" | "operator" | "leader";

export interface DirectoryItem {
  id: string;
  name: string;
  /** Tours que usan este operador / guía correo. */
  tours: number;
  /** Solo en guías correo. */
  phone?: string | null;
}

export interface DirectoryProvider {
  id: string;
  name: string;
  operators: DirectoryItem[];
  leaders: DirectoryItem[];
}

export interface NotDuplicatePair {
  kind: DirectoryKind;
  a: string;
  b: string;
}

export interface DirectoryData {
  providers: DirectoryProvider[];
  /** Operadores / guías correo que no encajan en ningún proveedor. */
  unassigned: { operators: DirectoryItem[]; leaders: DirectoryItem[] };
  /** Pares marcados como "no son el mismo": no se vuelven a avisar. */
  notDuplicates: NotDuplicatePair[];
}

// Las funciones de Postgres del directorio se llaman con este wrapper sin tipos.
type UntypedRpc = (
  fn: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;

// Valores que la importación mete cuando el tour no trae guía correo ("0", "-"...).
const isPlaceholderName = (name: string) => /^[0\s.\-–—]*$/.test(name);
const withoutPlaceholders = (items: DirectoryItem[]) =>
  items.filter((i) => !isPlaceholderName(i.name));

// ─── READ ─────────────────────────────────────────────────────────────────────
export async function fetchDirectory(): Promise<DirectoryData> {
  const [dir, nd] = await Promise.all([
    rpc("admin_get_directory"),
    rpc("admin_get_not_duplicates"),
  ]);
  if (dir.error) {
    throw new Error(`Error obteniendo el directorio: ${dir.error.message}`);
  }
  if (nd.error) {
    throw new Error(`Error obteniendo descartes: ${nd.error.message}`);
  }

  const raw = dir.data as Omit<DirectoryData, "notDuplicates">;
  return {
    providers: raw.providers.map((p) => ({
      ...p,
      leaders: withoutPlaceholders(p.leaders),
    })),
    unassigned: {
      ...raw.unassigned,
      leaders: withoutPlaceholders(raw.unassigned.leaders),
    },
    notDuplicates: (nd.data as NotDuplicatePair[] | null) ?? [],
  };
}

// ─── RENOMBRAR ────────────────────────────────────────────────────────────────
// El nombre anterior queda guardado como alias.
export async function renameDirectoryItem(
  kind: DirectoryKind,
  id: string,
  name: string,
): Promise<void> {
  const { error } = await rpc("admin_rename_directory_item", {
    p_kind: kind,
    p_id: id,
    p_name: name,
  });
  if (error) throw new Error(error.message);
}

// ─── FUSIONAR ─────────────────────────────────────────────────────────────────
// Deja `keepId` y absorbe a todos los de `removeIds`, de uno en uno (cada
// fusión es atómica).
export async function mergeDirectoryItems(
  kind: "operator" | "leader",
  keepId: string,
  removeIds: string[],
): Promise<void> {
  const fn = kind === "operator"
    ? "admin_merge_operators"
    : "admin_merge_tour_leaders";

  for (const removeId of removeIds) {
    const { error } = await rpc(fn, { p_keep: keepId, p_remove: removeId });
    if (error) throw new Error(error.message);
  }
}

// ─── "NO SON EL MISMO" ────────────────────────────────────────────────────────
export async function markNotDuplicate(
  kind: "operator" | "leader",
  ids: string[],
): Promise<void> {
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const { error } = await rpc("admin_mark_not_duplicate", {
        p_kind: kind,
        p_a: ids[i],
        p_b: ids[j],
      });
      if (error) throw new Error(error.message);
    }
  }
}

// ─── TELÉFONO DE GUÍA CORREO ──────────────────────────────────────────────────
export async function setLeaderPhone(
  id: string,
  phone: string,
): Promise<void> {
  const { error } = await rpc("admin_set_leader_phone", {
    p_id: id,
    p_phone: phone,
  });
  if (error) throw new Error(error.message);
}

// ─── AÑADIR ───────────────────────────────────────────────────────────────────
// `providerId` null = queda en "Sin proveedor".
export async function addOperator(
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

export async function addLeader(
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

export async function addProvider(name: string): Promise<string> {
  const { data, error } = await rpc("admin_add_provider", { p_name: name });
  if (error) throw new Error(error.message);
  return data as string;
}
// ─── ELIMINAR ─────────────────────────────────────────────────────────────────
export interface ItemUsage {
  tours: number;
  leaders: number;
}

// Cuántos tours (y guías correo, en el caso de un operador) quedarían sin él.
export async function getItemUsage(
  kind: "operator" | "leader",
  id: string,
): Promise<ItemUsage> {
  const { data, error } = await rpc("admin_directory_item_usage", {
    p_kind: kind,
    p_id: id,
  });
  if (error) throw new Error(error.message);
  const d = (data ?? {}) as Partial<ItemUsage>;
  return { tours: Number(d.tours ?? 0), leaders: Number(d.leaders ?? 0) };
}

// Los tours que lo usaban se quedan sin operador / guía correo.
export async function deleteDirectoryItem(
  kind: "operator" | "leader",
  id: string,
): Promise<void> {
  const { error } = await rpc("admin_delete_directory_item", {
    p_kind: kind,
    p_id: id,
  });
  if (error) throw new Error(error.message);
}
// ─── REGLAS DE ARCHIVOS POR OPERADOR ──────────────────────────────────────────
// Pegar al final de Directory.adapter.ts. Usa el mismo wrapper `rpc` sin tipos
// que el resto del archivo, así que no hace falta regenerar los tipos.
//
// Un operador con las dos reglas en false no exige archivos (es el "skip"):
// no hay ningún campo aparte que guardar.

export interface OperatorAttachmentRule {
  id: string;
  /** Foto Voucher obligatoria para cerrar los tours de este operador. */
  requires_voucher: boolean;
  /** Foto Grupal obligatoria para cerrar los tours de este operador. */
  requires_pax_photo: boolean;
}

export interface ProviderAttachmentRules {
  /** Si el proveedor no exige archivos, las reglas de sus operadores no cuentan. */
  skipsAttachments: boolean;
  rules: OperatorAttachmentRule[];
}

// `providerId` null = operadores que están en "Sin proveedor".
export async function fetchOperatorAttachmentRules(
  providerId: string | null,
): Promise<ProviderAttachmentRules> {
  const { data, error } = await rpc("admin_get_operator_attachment_rules", {
    p_provider_id: providerId,
  });
  if (error) throw new Error(error.message);

  const d = (data ?? {}) as {
    skips_attachments?: boolean;
    operators?: OperatorAttachmentRule[];
  };

  return {
    skipsAttachments: !!d.skips_attachments,
    rules: (d.operators ?? []).map((o) => ({
      id: o.id,
      requires_voucher: !!o.requires_voucher,
      requires_pax_photo: !!o.requires_pax_photo,
    })),
  };
}

// Guarda de una vez los cambios de varios operadores (atómico en la base de
// datos: o se aplican todos o ninguno).
export async function saveOperatorAttachmentRules(
  changes: OperatorAttachmentRule[],
): Promise<void> {
  if (changes.length === 0) return;

  const { error } = await rpc("admin_set_operator_attachment_rules", {
    p_rules: changes,
  });
  if (error) throw new Error(error.message);
}

// ─── TARIFAS POR OPERADOR ─────────────────────────────────────────────────────
// "city" = producto nuevo: ciudad (+ tipo opcional). Los otros seis son los de
// siempre y se siguen leyendo igual.
export type RateProduct =
  | "any"
  | "brujas"
  | "gante"
  | "two_cities"
  | "night"
  | "radio"
  | "city";

export interface OperatorRate {
  product: RateProduct;
  /** false = efectivo · true = factura */
  invoiced: boolean;
  /** Lo que se cobra (efectivo) o se factura. En radio: precio por radio. */
  price: number;
  /** Lo que recibe el guía. En factura y radio = price. */
  guide_pay: number;
  /** Solo en product "city". */
  city?: string | null;
  /** Solo en product "city". Puede incluir la duración: "8h", "10h". */
  tour_type?: string | null;
}

export interface OperatorRatesChange {
  operator_id: string;
  /** Lista completa del operador (reemplaza la anterior). Vacía = sin tarifa. */
  rates: OperatorRate[];
}

// Tarifas de los operadores de un proveedor (null = "Sin proveedor"),
// agrupadas por id de operador.
export async function fetchOperatorRates(
  providerId: string | null,
): Promise<Record<string, OperatorRate[]>> {
  const { data, error } = await rpc("admin_get_operator_rates", {
    p_provider_id: providerId,
  });
  if (error) throw new Error(error.message);

  const d = (data ?? {}) as {
    rates?: (OperatorRate & { operator_id: string })[];
  };

  const out: Record<string, OperatorRate[]> = {};
  for (const r of d.rates ?? []) {
    (out[r.operator_id] ??= []).push({
      product: r.product,
      invoiced: !!r.invoiced,
      price: Number(r.price),
      guide_pay: Number(r.guide_pay),
      city: r.city ?? null,
      tour_type: r.tour_type ?? null,
    });
  }
  return out;
}

export async function saveOperatorRates(
  changes: OperatorRatesChange[],
): Promise<void> {
  if (changes.length === 0) return;
  const { error } = await rpc("admin_set_operator_rates", { p_rates: changes });
  if (error) throw new Error(error.message);
}

// Ciudades de los tours desde noviembre de 2026, para sugerirlas en
// "+ Nuevo producto". Usa la función get_official_cities que ya existe.
export async function fetchRateCities(): Promise<string[]> {
  const { data, error } = await rpc("get_official_cities", {
    p_from: "2026-11-01",
  });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { city: string }[]).map((r) => r.city);
}
