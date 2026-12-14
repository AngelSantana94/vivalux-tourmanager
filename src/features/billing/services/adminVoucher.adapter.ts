import { supabase } from "../../../lib/supabaseClient";
import { getAuthHeader } from "./voucher.adapter";

// Lo que el voucher de administración pide al servidor: tablas admin_*,
// storage y los endpoints /api/vouchers/admin (la carpeta api no cambia).

// ⚠️ Bucket donde /api/vouchers/admin guarda los PDF. Ajústalo si es otro.
const ADMIN_BUCKET = "vouchers";

export interface Emisor {
  nombre: string;
  btw: string;
  email: string;
  telefono: string;
  ciudad: string;
}

export interface AdminVoucherResult {
  id: string;
  pdfUrl: string;
  fileName: string;
}

// Tour de un día, tal como se ofrece en el selector de EXP.
export interface TourOpcion {
  id: string;
  service_id: string | null;
  tour_type: string | null;
  operator: string | null;
  status: string | null;
}

export interface AdminVoucherRow {
  id: string;
  numero: number;
  anio: number;
  doc_numero: string;
  empresa: string;
  exp: string;
  total: number;
  pdf_path: string;
  created_at: string;
}

export interface NewAdminVoucherInput {
  exp: string;
  empresa: string;
  razonSocial: string;
  direccion: string;
  ciudad: string;
  codigoPostal: string;
  docTipo: "CIF" | "NIF";
  docNumero: string;
  items: { descripcion: string; importe: number }[];
  localGuides: string[];
  from: Emisor;
}

// El nombre del operador no es una columna de `tours`: está en la tabla
// `tour_operators` y se une por tour_operator_id. Al pedir
// `tour_operators(name)` en el select, Supabase lo devuelve anidado como
// objeto (o como array de un elemento, según cómo infiera la relación).
function nombreOperador(rel: unknown): string | null {
  const first = Array.isArray(rel) ? rel[0] : rel;
  const name = (first as { name?: unknown } | null | undefined)?.name;
  return typeof name === "string" && name.trim() !== "" ? name : null;
}

// FROM guardado de esta cuenta (la RLS ya limita a la propia fila).
export async function fetchAdminIssuer(): Promise<Emisor | null> {
  const { data, error } = await supabase
    .from("admin_voucher_issuers")
    .select("nombre, btw, email, telefono, ciudad")
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

// Últimas filas de admin_vouchers: de ahí salen las empresas ya registradas.
export async function fetchAdminVoucherRows() {
  const { data, error } = await supabase
    .from("admin_vouchers")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw new Error(error.message);
  return data ?? [];
}

// Tours de un día (el operador sale de tours.tour_operator_id -> tour_operators),
// ordenados por operador y, dentro de cada uno, por tipo de tour.
export async function fetchToursOfDay(date: string): Promise<TourOpcion[]> {
  const { data, error } = await supabase
    .from("tours")
    .select("id, service_id, tour_type, status, tour_operators(name)")
    .eq("date", date);

  if (error) throw new Error(error.message);

  const opciones: TourOpcion[] = (data ?? []).map((f) => ({
    id: String(f.id),
    service_id: f.service_id ?? null,
    tour_type: f.tour_type ?? null,
    operator: nombreOperador(f.tour_operators),
    status: f.status ?? null,
  }));

  opciones.sort(
    (a, b) =>
      (a.operator ?? "").localeCompare(b.operator ?? "") ||
      (a.tour_type ?? "").localeCompare(b.tour_type ?? ""),
  );

  return opciones;
}

// Historial (los 200 últimos). month = "" -> todos.
export async function fetchAdminVoucherHistory(
  month: string,
): Promise<AdminVoucherRow[]> {
  let q = supabase
    .from("admin_vouchers")
    .select(
      "id, numero, anio, doc_numero, empresa, exp, total, pdf_path, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (month) {
    const [y, mo] = month.split("-").map(Number);
    q = q
      .gte("created_at", new Date(y, mo - 1, 1).toISOString())
      .lt("created_at", new Date(y, mo, 1).toISOString());
  }

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

// URL firmada (1 hora) del PDF: las firmadas caducan, por eso no se guardan.
export async function createAdminVoucherSignedUrl(
  pdfPath: string,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(ADMIN_BUCKET)
    .createSignedUrl(pdfPath, 60 * 60);

  if (error || !data) throw new Error(error?.message ?? "sin URL firmada");
  return data.signedUrl;
}

// Si el servidor responde con error, el mensaje de `error` (si lo hay) viaja en
// la excepción; vacío = el llamador usa su texto por defecto.
export async function generateAdminVoucher(
  input: NewAdminVoucherInput,
): Promise<AdminVoucherResult> {
  const res = await fetch("/api/vouchers/admin", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await getAuthHeader()),
    },
    body: JSON.stringify(input),
  });

  if (!res.ok) {
    const msg = await res.json().catch(() => null);
    throw new Error(msg?.error ?? "");
  }

  return (await res.json()) as AdminVoucherResult;
}

export async function deleteAdminVoucher(id: string): Promise<void> {
  const res = await fetch(`/api/vouchers/admin/${id}`, {
    method: "DELETE",
    headers: await getAuthHeader(),
  });
  if (!res.ok) throw new Error("delete failed");
}
