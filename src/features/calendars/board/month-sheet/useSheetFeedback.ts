import { useCallback, useEffect, useState } from "react";
import type { CalendarEvent } from "../../../../shared/domain/tours";
import { errMsg } from "./helpers";
import type { Toast } from "./types";

// ─── GUARDADO Y AVISOS ──────────────────────────────────────────────────────
// `run` envuelve cualquier guardado de una celda: marca la celda como "guardando"
// (spinner), la pinta de verde un instante al terminar y, si falla, muestra el
// error en el aviso de abajo. El aviso se cierra solo a los 4,5 s.
export function useSheetFeedback() {
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const run = useCallback(
    async (ev: CalendarEvent, colKey: string, job: () => Promise<void>) => {
      const key = `${ev.id}:${colKey}`;
      setSaving((s) => new Set(s).add(key));
      try {
        await job();
        setSavedKey(key);
        setTimeout(() => setSavedKey((k) => (k === key ? null : k)), 1100);
      } catch (err) {
        setToast({ kind: "error", msg: errMsg(err) });
      } finally {
        setSaving((s) => {
          const n = new Set(s);
          n.delete(key);
          return n;
        });
      }
    },
    [],
  );

  return { saving, savedKey, toast, setToast, run };
}
