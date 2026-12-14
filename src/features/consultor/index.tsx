import { useAuth } from "../auth";
import ConsultorWidget from "./ConsultorWidget";

// API pública de la sección. Quién ve a Mila (solo admin) lo decide
// layout/Assistants.tsx; aquí solo se espera a tener el perfil cargado.
export function Consultor() {
  const { profile } = useAuth();
  if (!profile) return null;
  return <ConsultorWidget profile={profile} />;
}
