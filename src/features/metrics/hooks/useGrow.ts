import { useEffect, useState } from "react";

// Devuelve false en el primer render y true justo después: sirve para que las
// barras (CSS transition) arranquen en 0 y crezcan hasta su tamaño real.
export function useGrow(): boolean {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setGrown(true));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, []);
  return grown;
}
