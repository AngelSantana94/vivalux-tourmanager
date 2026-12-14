import { supabase } from "../../../lib/supabaseClient";

// Avisa cuando cambia algo en `tours` o `tour_assignments`.
// Nota: RLS filtra lo que cada cuenta puede ver. Una guía solo recibirá eventos
// de los tours donde es lead o back-up; la coordinadora recibe todo.
// Devuelve la función para cancelar la suscripción.
export function subscribeToTourChanges(onChange: () => void): () => void {
  const channel = supabase
    .channel("tours-changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "tours" },
      onChange,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "tour_assignments" },
      onChange,
    )
    .subscribe();

  return () => {
    void channel.unsubscribe();
  };
}
