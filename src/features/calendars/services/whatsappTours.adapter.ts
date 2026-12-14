import { supabase } from "../../../lib/supabaseClient";
import { fixPhonePrefix } from "../../../shared/utils/phonePrefix";
import { readEdgeError } from "./readEdgeError";
import type {
  WhatsappConfirmResult,
  WhatsappOverrides,
  WhatsappPreview,
} from "./whatsappTours.types";

// ─── TOURS DESDE WHATSAPP (edge import-tour-whatsapp) ────────────────────────
// Dos pasos, igual que la foto: `preview` no escribe nada y devuelve qué se
// haría; `confirm` lo hace. La edge recalcula todo con el mismo texto, así que
// solo hay que reenviar el texto y el año, más las ediciones de la admin
// (`overrides`), que se aplican sobre cada fila parseada por su `index`.

const FN = "import-tour-whatsapp";

// El teléfono del guía correo sale a veces como "++32…" o "+0032…": se
// normaliza el prefijo antes de enviarlo (ver shared/utils/phonePrefix).
function cleanOverrides(overrides?: WhatsappOverrides): WhatsappOverrides {
  const out: WhatsappOverrides = {};
  for (const [index, row] of Object.entries(overrides ?? {})) {
    out[Number(index)] =
      row.leader_phone != null
        ? { ...row, leader_phone: fixPhonePrefix(row.leader_phone) }
        : row;
  }
  return out;
}

async function call<T>(
  action: "preview" | "confirm",
  text: string,
  year?: number,
  overrides?: WhatsappOverrides,
): Promise<T> {
  const clean = cleanOverrides(overrides);
  const hasOverrides = Object.keys(clean).length > 0;
  const { data, error } = await supabase.functions.invoke(FN, {
    body: {
      action,
      text,
      ...(year ? { year } : {}),
      ...(hasOverrides ? { overrides: clean } : {}),
    },
  });
  if (error) throw new Error(await readEdgeError(error));
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export async function previewWhatsappTours(
  text: string,
  year?: number,
): Promise<WhatsappPreview> {
  const data = await call<Partial<WhatsappPreview>>("preview", text, year);
  return {
    rows: data.rows ?? [],
    ignored: data.ignored ?? [],
    warnings: data.warnings ?? [],
    summary: data.summary ?? {
      toInsert: 0,
      toFill: 0,
      unchanged: 0,
      conflicts: 0,
      generatedIds: 0,
      withDifferences: 0,
    },
  };
}

export async function confirmWhatsappTours(
  text: string,
  year?: number,
  overrides?: WhatsappOverrides,
): Promise<WhatsappConfirmResult> {
  const data = await call<Partial<WhatsappConfirmResult>>(
    "confirm",
    text,
    year,
    overrides,
  );
  return {
    inserted: data.inserted ?? 0,
    filled: data.filled ?? 0,
    unchanged: data.unchanged ?? 0,
    conflicts: data.conflicts ?? [],
    warnings: data.warnings ?? [],
    sheet: data.sheet ?? {},
    errors: data.errors ?? [],
  };
}

// ─── TOUR LEADERS DE VISOLUME ────────────────────────────────────────────────
// Para emparejar el "TL" del mensaje con un guía que ya existe en la BD. Sin
// proveedor Visolume (o con error) devuelve [] y no se empareja nada.
export async function fetchVisolumeLeaders(): Promise<
  { id: string; name: string; phone: string | null }[]
> {
  const { data: prov } = await supabase
    .from("providers")
    .select("id")
    .ilike("name", "%visolume%")
    .limit(1)
    .maybeSingle();
  if (!prov?.id) return [];

  const { data } = await supabase
    .from("tour_leaders")
    .select("id, name, phone")
    .eq("provider_id", prov.id);
  return data ?? [];
}
