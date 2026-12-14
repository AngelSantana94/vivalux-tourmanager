import { supabase } from "../../../lib/supabaseClient";

// Qué archivos exige el cierre de un tour. Lo decide la base de datos
// (función tour_attachment_requirements) según el operador y el proveedor del
// tour, y es la misma regla que aplica la función que finaliza el tour.
export interface AttachmentRequirements {
  pax: boolean; // foto de grupo
  voucher: boolean;
}

// Si no se puede saber (error de red, función aún sin crear...) se exige todo,
// que es como funcionaba antes: un fallo nunca deja finalizar sin archivos.
export const REQUIRE_ALL: AttachmentRequirements = {
  pax: true,
  voucher: true,
};

export async function fetchAttachmentRequirements(
  tourId: string,
): Promise<AttachmentRequirements> {
  const { data, error } = await supabase.rpc("tour_attachment_requirements", {
    p_tour_id: tourId,
  });

  if (error) throw new Error(error.message);

  const row = data?.[0];
  if (!row) return REQUIRE_ALL;

  return {
    pax: !!row.requires_pax_photo,
    voucher: !!row.requires_voucher,
  };
}
