// Proveedor Visolume: nombre, alias y resolución de su id en la BD.
// Lo usan sync-google-sheets-visolume e import-tour-whatsapp.
import { type Db, norm } from "./sheet-core.ts";

export const PROVIDER_NAME = "Visolume";
// "Visolumen" fue un fallo de escritura; se acepta como alias para no crear un
// proveedor duplicado si alguna vez aparece así.
export const PROVIDER_ALIASES = ["visolume", "visolumen"];
export const isOwnProviderName = (n: string) =>
  PROVIDER_ALIASES.includes(norm(n));

let CACHE: string | null = null;

// create=false: solo lo busca (null si todavía no existe). Útil en vistas previas.
export async function getVisolumeProviderId(
  supabase: Db,
  create = true,
): Promise<string | null> {
  if (CACHE) return CACHE;
  const { data, error } = await supabase.from("providers").select("id, name");
  if (error) throw new Error(`No pude leer 'providers': ${error.message}`);
  const hit = ((data ?? []) as { id: string; name: string }[])
    .find((p) => isOwnProviderName(p.name));
  if (hit) return (CACHE = hit.id);
  if (!create) return null;
  const id = crypto.randomUUID();
  const { error: e2 } = await supabase.from("providers").insert({
    id,
    name: PROVIDER_NAME,
  });
  if (e2) throw new Error(`No pude crear el proveedor: ${e2.message}`);
  return (CACHE = id);
}
