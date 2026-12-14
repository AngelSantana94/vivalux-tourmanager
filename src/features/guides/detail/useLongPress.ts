import { useCallback, useEffect, useRef } from "react";

// Pulsación larga en un día vacío (móvil) para añadir una nota. Un toque normal
// no hace nada, para poder hacer scroll con el dedo sin abrir nada; si el dedo
// se mueve el navegador cancela el gesto.
export function useLongPress(onLongPress: (key: string) => void, ms = 550) {
  const timer = useRef<number | null>(null);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const start = useCallback(
    (key: string) => {
      clear();
      timer.current = window.setTimeout(() => {
        timer.current = null;
        navigator.vibrate?.(10);
        onLongPress(key);
      }, ms);
    },
    [clear, onLongPress, ms],
  );

  useEffect(() => clear, [clear]);

  return { start, clear };
}
