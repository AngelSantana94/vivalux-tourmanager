import { useAuth } from "../features/auth";
import { Consultor } from "../features/consultor";
import { GuideHelpWidget } from "../features/support";

// Asistente flotante según el rol:
//  - Coordinación (admin): Mila, el consultor.
//  - Guías: Nora, la ayuda y los tickets.
export default function Assistants() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Consultor /> : <GuideHelpWidget />;
}