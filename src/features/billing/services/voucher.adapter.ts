import { supabase } from "../../../lib/supabaseClient";

// Todo lo que el voucher pide al servidor: tablas y storage de Supabase y los
// endpoints /api/vouchers (la carpeta api no cambia).

export interface VoucherRow {
  id: string;
  numero: string;
  empresa: string;
  importe: number;
  pdf_path: string;
  created_at: string;
}

export interface VoucherSuggestionRow {
  empresa: string;
  nif: string;
  direccion: string;
  cp_ciudad: string;
  guia_tour: string;
  concepto: string;
  guia_encargado: string;
  created_at: string;
}

export interface GuideTodayTour {
  id: string;
  tour_type: string | null;
  period: string;
  start_time: string | null;
  status: string | null;
  completed_at: string | null;
  voucher_photo_url: unknown;
}

export interface NewVoucherInput {
  empresa: string;
  nif: string;
  direccion: string;
  cpCiudad: string;
  guiaTour: string;
  concepto: string;
  importe: number;
  pax: number;
  guiaEncargado: string;
  radios?: { cantidad: number; precio: number };
}

export interface CreatedVoucher {
  id: string;
  pdfUrl: string;
  numero: string;
}

export async function getAuthHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// "2026-10" -> rango [1 oct, 1 nov)
function monthRange(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return {
    from: new Date(y, mo - 1, 1).toISOString(),
    to: new Date(y, mo, 1).toISOString(),
  };
}

// Historial del usuario (los 200 últimos). month = "" -> todos.
export async function fetchVoucherHistory(
  month: string,
): Promise<VoucherRow[]> {
  let q = supabase
    .from("vouchers")
    .select("id, numero, empresa, importe, pdf_path, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (month) {
    const { from, to } = monthRange(month);
    q = q.gte("created_at", from).lt("created_at", to);
  }

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

// Datos de vouchers anteriores, para sugerir empresas y guías en el formulario.
export async function fetchVoucherSuggestions(): Promise<
  VoucherSuggestionRow[]
> {
  const { data, error } = await supabase
    .from("vouchers")
    .select(
      "empresa, nif, direccion, cp_ciudad, guia_tour, concepto, guia_encargado, created_at",
    )
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

// URL firmada (1 hora) del PDF de un voucher.
export async function createVoucherSignedUrl(pdfPath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("vouchers")
    .createSignedUrl(pdfPath, 60 * 60);

  if (error || !data) throw new Error(error?.message ?? "sin URL firmada");
  return data.signedUrl;
}

export async function generateVoucher(
  input: NewVoucherInput,
): Promise<CreatedVoucher> {
  const res = await fetch("/api/vouchers", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await getAuthHeader()),
    },
    body: JSON.stringify(input),
  });

  if (!res.ok) throw new Error("No se pudo generar el voucher");
  return (await res.json()) as CreatedVoucher;
}

export async function deleteVoucher(id: string): Promise<void> {
  const res = await fetch(`/api/vouchers/${id}`, {
    method: "DELETE",
    headers: await getAuthHeader(),
  });
  if (!res.ok) throw new Error("delete failed");
}

// Tours de un día en los que el guía es titular o back-up.
export async function fetchGuideToursOfDay(
  guideId: string,
  date: string,
): Promise<GuideTodayTour[]> {
  const { data, error } = await supabase
    .from("tours")
    .select(
      "id, tour_type, period, start_time, status, completed_at, voucher_photo_url",
    )
    .eq("date", date)
    .or(
      ["guide_lead_id", "backup_1_id", "backup_2_id", "backup_3_id"]
        .map((c) => `${c}.eq.${guideId}`)
        .join(","),
    );

  if (error) throw new Error(error.message);
  return data ?? [];
}
