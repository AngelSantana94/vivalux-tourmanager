import { supabase } from "../../../lib/supabaseClient";
import {
  createLeader,
  createOperator,
  createProvider,
} from "../../../shared/domain/tours";
import {
  parseAttachmentRules,
  parseDirectory,
  parseItemUsage,
  parseNotDuplicates,
  parseOperatorRates,
} from "./directory.parsers";
import type {
  DirectoryData,
  DirectoryKind,
  ItemUsage,
  OperatorAttachmentRule,
  OperatorRatesChange,
  OperatorRate,
  ProviderAttachmentRules,
} from "./directory.types";

// ─── READ ─────────────────────────────────────────────────────────────────────
export async function fetchDirectory(): Promise<DirectoryData> {
  const [dir, nd] = await Promise.all([
    supabase.rpc("admin_get_directory"),
    supabase.rpc("admin_get_not_duplicates"),
  ]);
  if (dir.error) {
    throw new Error(`Error obteniendo el directorio: ${dir.error.message}`);
  }
  if (nd.error) {
    throw new Error(`Error obteniendo descartes: ${nd.error.message}`);
  }

  return {
    ...parseDirectory(dir.data),
    notDuplicates: parseNotDuplicates(nd.data),
  };
}

// ─── RENOMBRAR ────────────────────────────────────────────────────────────────
// El nombre anterior queda guardado como alias.
export async function renameDirectoryItem(
  kind: DirectoryKind,
  id: string,
  name: string,
): Promise<void> {
  const { error } = await supabase.rpc("admin_rename_directory_item", {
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
  for (const removeId of removeIds) {
    const args = { p_keep: keepId, p_remove: removeId };
    const { error } =
      kind === "operator"
        ? await supabase.rpc("admin_merge_operators", args)
        : await supabase.rpc("admin_merge_tour_leaders", args);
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
      const { error } = await supabase.rpc("admin_mark_not_duplicate", {
        p_kind: kind,
        p_a: ids[i],
        p_b: ids[j],
      });
      if (error) throw new Error(error.message);
    }
  }
}

// ─── TELÉFONO DE GUÍA CORREO ──────────────────────────────────────────────────
export async function setLeaderPhone(id: string, phone: string): Promise<void> {
  const { error } = await supabase.rpc("admin_set_leader_phone", {
    p_id: id,
    p_phone: phone,
  });
  if (error) throw new Error(error.message);
}

// ─── AÑADIR ───────────────────────────────────────────────────────────────────
// Ya existen en el dominio de tours (mismas RPC): se reutilizan, no se duplican.
// `providerId` / `operatorId` null = queda en "Sin proveedor" / sin operador.
export const addOperator = createOperator;
export const addLeader = createLeader;
export const addProvider = createProvider;

// ─── ELIMINAR ─────────────────────────────────────────────────────────────────
// Cuántos tours (y guías correo, en el caso de un operador) quedarían sin él.
export async function getItemUsage(
  kind: "operator" | "leader",
  id: string,
): Promise<ItemUsage> {
  const { data, error } = await supabase.rpc("admin_directory_item_usage", {
    p_kind: kind,
    p_id: id,
  });
  if (error) throw new Error(error.message);
  return parseItemUsage(data);
}

// Los tours que lo usaban se quedan sin operador / guía correo.
export async function deleteDirectoryItem(
  kind: "operator" | "leader",
  id: string,
): Promise<void> {
  const { error } = await supabase.rpc("admin_delete_directory_item", {
    p_kind: kind,
    p_id: id,
  });
  if (error) throw new Error(error.message);
}

// ─── REGLAS DE ARCHIVOS POR OPERADOR ──────────────────────────────────────────
// `providerId` null = operadores que están en "Sin proveedor".
// El tipo generado pide string aunque la función acepta null (= sin proveedor);
// mismo caso que `p_color` en setProviderColor.
export async function fetchOperatorAttachmentRules(
  providerId: string | null,
): Promise<ProviderAttachmentRules> {
  const { data, error } = await supabase.rpc(
    "admin_get_operator_attachment_rules",
    { p_provider_id: providerId as string },
  );
  if (error) throw new Error(error.message);
  return parseAttachmentRules(data);
}

// Guarda de una vez los cambios de varios operadores (atómico en la base de
// datos: o se aplican todos o ninguno).
export async function saveOperatorAttachmentRules(
  changes: OperatorAttachmentRule[],
): Promise<void> {
  if (changes.length === 0) return;

  const { error } = await supabase.rpc("admin_set_operator_attachment_rules", {
    p_rules: changes.map((c) => ({ ...c })),
  });
  if (error) throw new Error(error.message);
}

// ─── TARIFAS POR OPERADOR ─────────────────────────────────────────────────────
// Tarifas de los operadores de un proveedor (null = "Sin proveedor"),
// agrupadas por id de operador.
export async function fetchOperatorRates(
  providerId: string | null,
): Promise<Record<string, OperatorRate[]>> {
  const { data, error } = await supabase.rpc("admin_get_operator_rates", {
    p_provider_id: providerId as string,
  });
  if (error) throw new Error(error.message);
  return parseOperatorRates(data);
}

export async function saveOperatorRates(
  changes: OperatorRatesChange[],
): Promise<void> {
  if (changes.length === 0) return;
  const { error } = await supabase.rpc("admin_set_operator_rates", {
    p_rates: changes.map((c) => ({
      operator_id: c.operator_id,
      rates: c.rates.map((r) => ({ ...r })),
    })),
  });
  if (error) throw new Error(error.message);
}

// Ciudades de los tours desde noviembre de 2026, para sugerirlas en
// "+ Nuevo producto". Usa la función get_official_cities que ya existe.
export async function fetchRateCities(): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_official_cities", {
    p_from: "2026-11-01",
  });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.city);
}
