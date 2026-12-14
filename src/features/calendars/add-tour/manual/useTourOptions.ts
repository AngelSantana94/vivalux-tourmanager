// Sugerencias de operador, tour leader y tipo según lo ya elegido.
import { useMemo } from "react";
import { indexPairs, indexTourTypes, tourTypeItems } from "./relations";
import { norm } from "./helpers";
import type { TourLists } from "./useTourLists";
import type { FormState } from "./types";

export function useTourOptions(
  { providers, operators, leaders, tourLinks }: TourLists,
  form: FormState,
) {
  // ── Índices de relaciones (se recalculan solo si cambian los tours) ───────
  const operatorsByProvider = useMemo(
    () => indexPairs(tourLinks, "provider_id", "tour_operator_id"),
    [tourLinks],
  );
  const leadersByOperator = useMemo(
    () => indexPairs(tourLinks, "tour_operator_id", "tour_leader_id"),
    [tourLinks],
  );
  const typesByProvider = useMemo(
    () => indexTourTypes(tourLinks, "provider_id"),
    [tourLinks],
  );
  const typesByOperator = useMemo(
    () => indexTourTypes(tourLinks, "tour_operator_id"),
    [tourLinks],
  );

  // Lo escrito se reconoce como existente aunque no se haya pulsado la opción
  // de la lista (mismo criterio que usa handleSave).
  const selectedProviderId = useMemo(
    () =>
      providers.find((p) => norm(p.name) === norm(form.provider_name))?.id ??
      null,
    [providers, form.provider_name],
  );

  const selectedOperatorId = useMemo(
    () =>
      operators.find((o) => norm(o.name) === norm(form.tour_operator_name))
        ?.id ?? null,
    [operators, form.tour_operator_name],
  );

  // Operadores que ya han trabajado con el proveedor elegido.
  const operatorOptions = useMemo(() => {
    const ids = selectedProviderId
      ? operatorsByProvider.get(selectedProviderId)
      : null;
    return ids ? operators.filter((o) => ids.has(o.id)) : [];
  }, [operators, operatorsByProvider, selectedProviderId]);

  // Guías correo que ya han trabajado con el operador elegido.
  const leaderOptions = useMemo(() => {
    const ids = selectedOperatorId
      ? leadersByOperator.get(selectedOperatorId)
      : null;
    return ids ? leaders.filter((l) => ids.has(l.id)) : [];
  }, [leaders, leadersByOperator, selectedOperatorId]);

  // Tipos de tour del operador; si el operador no tiene ninguno todavía,
  // los del proveedor. Sin proveedor ni operador conocidos no hay sugerencias
  // (el campo es opcional y se puede escribir uno nuevo).
  const tourTypeOptions = useMemo(() => {
    if (selectedOperatorId) {
      const items = tourTypeItems(typesByOperator, selectedOperatorId);
      if (items.length > 0) return items;
    }
    if (selectedProviderId) {
      return tourTypeItems(typesByProvider, selectedProviderId);
    }
    return [];
  }, [
    selectedOperatorId,
    selectedProviderId,
    typesByOperator,
    typesByProvider,
  ]);

  return {
    selectedProviderId,
    operatorOptions,
    leaderOptions,
    tourTypeOptions,
  };
}
