import { useCallback, useEffect, useMemo, useState } from "react";
import { COLUMNS, HIDEABLE_KEYS } from "./columns";
import { HIDDEN_LS_KEY } from "./constants";
import type { Column } from "./types";

function loadHidden(): Set<string> {
  try {
    const raw = localStorage.getItem(HIDDEN_LS_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(
      Array.isArray(arr)
        ? arr.filter(
            (k): k is string => typeof k === "string" && HIDEABLE_KEYS.has(k),
          )
        : [],
    );
  } catch {
    return new Set();
  }
}

// ─── COLUMNAS OCULTAS ───────────────────────────────────────────────────────
// La elección se recuerda en localStorage. Fecha y Tour no se pueden ocultar.
export function useHiddenColumns() {
  const [hidden, setHidden] = useState<Set<string>>(loadHidden);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_LS_KEY, JSON.stringify([...hidden]));
    } catch {
      /* sin almacenamiento: la elección solo dura la sesión */
    }
  }, [hidden]);

  const visibleCols = useMemo(
    () => COLUMNS.filter((c) => c.fixed || !hidden.has(c.key)),
    [hidden],
  );

  // Para cada columna visible: las ocultas que vienen justo detrás de ella.
  const hiddenAfter = useMemo(() => {
    const map = new Map<string, Column[]>();
    let last: string | null = null;
    for (const c of COLUMNS) {
      if (c.fixed || !hidden.has(c.key)) last = c.key;
      else if (last) map.set(last, [...(map.get(last) ?? []), c]);
    }
    return map;
  }, [hidden]);

  const showColumns = useCallback((keys: string[]) => {
    setHidden((h) => {
      const n = new Set(h);
      keys.forEach((k) => n.delete(k));
      return n;
    });
  }, []);

  const toggleColumn = useCallback((key: string) => {
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  }, []);

  const showAll = useCallback(() => setHidden(new Set()), []);

  return {
    hidden,
    visibleCols,
    hiddenAfter,
    showColumns,
    toggleColumn,
    showAll,
  };
}
