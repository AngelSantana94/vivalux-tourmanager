import { useCallback, useEffect, useState } from "react";
import { loadContext } from "../context";
import { EMPTY_AGENDA, type Agenda } from "../types";

// Lo que Mila sabe: el JSON de contexto (va en el prompt) y la agenda
// (tours, guías, disponibilidad) que usan las tarjetas. Se recarga CADA vez
// que se abre Mila y tras cada cambio hecho desde una tarjeta.
export function useConsultorContext(open: boolean) {
  const [context, setContext] = useState("");
  const [agenda, setAgenda] = useState<Agenda>(EMPTY_AGENDA);
  const [contextReady, setContextReady] = useState(false);

  const refresh = useCallback(async () => {
    const res = await loadContext();
    setContext(res.json);
    setAgenda(res.agenda);
    setContextReady(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setContextReady(false);
    refresh().catch(() => {
      setContext("No se pudo cargar el contexto.");
      setContextReady(true);
    });
  }, [open, refresh]);

  // Tras asignar, confirmar o editar un tour: se vuelve a leer todo.
  const onChanged = useCallback(() => {
    refresh().catch(() => {});
  }, [refresh]);

  return { context, agenda, contextReady, onChanged };
}
