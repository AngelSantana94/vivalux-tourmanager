import { useEffect, useState } from "react";
import { supabase } from "./../Services/Supabase.adapter";

// Qué archivos exige el cierre de un tour. Lo decide la base de datos
// (función tour_attachment_requirements) según el operador y el proveedor del
// tour, y es la misma regla que aplica la función que finaliza el tour.
export interface AttachmentRequirements {
  pax: boolean; // foto de grupo
  voucher: boolean;
}

// Si no se puede saber (error de red, función aún sin crear...) se exige todo,
// que es como funcionaba antes: un fallo nunca deja finalizar sin archivos.
const REQUIRE_ALL: AttachmentRequirements = { pax: true, voucher: true };

interface RequirementsRow {
  requires_pax_photo?: boolean | null;
  requires_voucher?: boolean | null;
}

export async function fetchAttachmentRequirements(
  tourId: string,
): Promise<AttachmentRequirements> {
  const { data, error } = await supabase.rpc("tour_attachment_requirements", {
    p_tour_id: tourId,
  });

  if (error) throw new Error(error.message);

  const row = (Array.isArray(data) ? data[0] : data) as
    | RequirementsRow
    | null
    | undefined;

  if (!row) return REQUIRE_ALL;

  return {
    pax: !!row.requires_pax_photo,
    voucher: !!row.requires_voucher,
  };
}

// `requirements` es null mientras carga. Se vuelve a pedir si cambia el
// operador o el proveedor del tour (cuando la coordinadora guarda la edición).
export function useAttachmentRequirements(
  tourId: string,
  operatorId: string | null,
  providerId: string | null,
): { requirements: AttachmentRequirements | null } {
  const [requirements, setRequirements] = useState<
    AttachmentRequirements | null
  >(null);

  useEffect(() => {
    let cancelled = false;

    fetchAttachmentRequirements(tourId)
      .then((value) => {
        if (!cancelled) setRequirements(value);
      })
      .catch((err) => {
        console.error("Error cargando qué archivos exige el tour:", err);
        if (!cancelled) setRequirements(REQUIRE_ALL);
      });

    return () => {
      cancelled = true;
    };
  }, [tourId, operatorId, providerId]);

  return { requirements };
}
