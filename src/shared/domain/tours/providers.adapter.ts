import { supabase } from "../../../lib/supabaseClient";

// ─── CREAR PROVEEDOR / OPERADOR / GUÍA CORREO ────────────────────────────────
// Las tablas providers, tour_operators y tour_leaders no tienen política de
// INSERT: se crean con RPC SECURITY DEFINER que comprueban is_admin() y
// duplicados/alias en el servidor. Todas devuelven el id creado.
export async function createProvider(name: string): Promise<string> {
  const { data, error } = await supabase.rpc("admin_add_provider", {
    p_name: name,
  });
  if (error) throw new Error(error.message);
  return data;
}

// `providerId` vincula el operador nuevo a su proveedor.
export async function createOperator(
  name: string,
  providerId: string | null,
): Promise<string> {
  const { data, error } = await supabase.rpc("admin_add_operator", {
    p_name: name,
    p_provider_id: providerId ?? undefined,
  });
  if (error) throw new Error(error.message);
  return data;
}

// `operatorId` vincula el guía correo nuevo a su operador.
export async function createLeader(
  name: string,
  phone: string,
  operatorId: string | null,
): Promise<string> {
  const { data, error } = await supabase.rpc("admin_add_leader", {
    p_name: name,
    p_phone: phone,
    p_operator_id: operatorId ?? undefined,
  });
  if (error) throw new Error(error.message);
  return data;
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
  const { error } = await supabase.rpc("admin_set_provider_color", {
    p_provider_id: providerId ?? undefined,
    // El tipo generado pide string aunque la función acepta null (= color por defecto).
    p_color: color as string,
    p_agenda: agenda,
    p_gradient: gradient ?? undefined,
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
  const { data, error } = await supabase
    .from("providers")
    .select("id, color, color_bruselas, gradient, gradient_bruselas");
  if (error) throw new Error(`Error obteniendo colores: ${error.message}`);

  const out: Record<string, ProviderColorRow> = {};
  for (const r of data ?? []) {
    out[r.id] = {
      color: r.color,
      colorBruselas: r.color_bruselas,
      gradient: r.gradient,
      gradientBruselas: r.gradient_bruselas,
    };
  }
  return out;
}
