import { useEffect, useMemo, useState } from "react";
import {
  fetchEditorReferenceData,
  type EditorGuide,
  type EditorReferenceData,
} from "../../services/eventBody.adapter";

// Guías, proveedores, operadores y guías correo para editar el tour.
// SOLO para la coordinadora: un guía normal no descarga nada de esto.
export function useReferenceData(isAdmin: boolean) {
  const [data, setData] = useState<EditorReferenceData | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void fetchEditorReferenceData().then((d) => {
      if (!cancelled) setData(d);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const guides: EditorGuide[] = useMemo(() => data?.guides ?? [], [data]);

  // Radios que tiene registradas cada guía (guide_id -> cantidad). Solo es una
  // referencia para la coordinadora; no limita lo que asigna a cada tour.
  const radioStock = useMemo(
    () =>
      Object.fromEntries(guides.map((g) => [g.id, g.radio_quantity ?? 0])) as Record<
        string,
        number
      >,
    [guides],
  );

  return {
    guides,
    radioStock,
    providers: useMemo(() => data?.providers ?? [], [data]),
    operators: useMemo(() => data?.operators ?? [], [data]),
    tourLeaders: useMemo(() => data?.tourLeaders ?? [], [data]),
    leaderOperators: useMemo(
      () => data?.leaderOperators ?? new Map<string, Set<string>>(),
      [data],
    ),
  };
}
