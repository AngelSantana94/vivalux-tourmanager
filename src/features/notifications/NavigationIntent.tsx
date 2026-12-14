/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

// Vistas a las que puede llevar una notificación (subconjunto de ActiveView).
// Hoy todas aterrizan en el calendario: ahí se abre el tour y ahí está el
// panel lateral donde la coordinadora ve la disponibilidad de los guías.
export type IntentView = "calendario" | "guias";

// A dónde ir y con qué contexto. CalendarView lee `target`, abre lo que toque
// y llama a `clear()`.
//  · tourId  → abre ese tour (EventPage).
//  · date    → deja el calendario en esa fecha (YYYY-MM-DD).
export interface NavTarget {
  view: IntentView;
  date: string | null;
  tourId: string | null;
  guideId?: string | null;
}

interface NavigationIntentValue {
  target: NavTarget | null;
  go: (target: NavTarget) => void;
  clear: () => void;
}

const NavigationIntentContext = createContext<NavigationIntentValue | null>(null);

export function NavigationIntentProvider({
  onChangeView,
  children,
}: {
  onChangeView: (view: IntentView) => void;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<NavTarget | null>(null);

  const go = useCallback(
    (t: NavTarget) => {
      setTarget(t);
      onChangeView(t.view);
    },
    [onChangeView],
  );

  const clear = useCallback(() => setTarget(null), []);

  const value = useMemo(() => ({ target, go, clear }), [target, go, clear]);

  return (
    <NavigationIntentContext.Provider value={value}>
      {children}
    </NavigationIntentContext.Provider>
  );
}

export function useNavigationIntent(): NavigationIntentValue {
  const ctx = useContext(NavigationIntentContext);
  if (!ctx) {
    throw new Error(
      "useNavigationIntent debe usarse dentro de <NavigationIntentProvider>",
    );
  }
  return ctx;
}