import { useEffect, useRef, useState } from "react";

// Carga datos con cancelación y recarga al cambiar las dependencias.
export function useAsyncData<T>(
  loader: () => Promise<T>,
  deps: unknown[],
  errorFallback: string,
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);

    loaderRef
      .current()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        console.error(errorFallback, err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : errorFallback);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error };
}
