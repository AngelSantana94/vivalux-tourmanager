import { useEffect, useMemo, useRef, useState } from "react";
import { canonCity } from "../../../shared/domain/billing";
import {
  fetchOperatorRates,
  fetchRateCities,
  saveOperatorRates,
} from "../services/directory.adapter";
import type {
  DirectoryItem,
  OperatorRatesChange,
  RateProduct,
} from "../services/directory.types";
import {
  customLabel,
  customValue,
  guideOf,
  newKey,
  num,
  signature,
  toRow,
  validate,
  type CustomOption,
  type Row,
} from "./rateRow";

/**
 * Estado de las tarifas: carga, borrador por operador, validación y guardado.
 * `providerId` null = operadores de "Sin proveedor".
 */
export function useOperatorRates(
  providerId: string | null,
  operators: DirectoryItem[],
  onDirtyChange?: (dirty: boolean) => void,
) {
  const [saved, setSaved] = useState<Record<string, Row[]>>({});
  const [draft, setDraft] = useState<Record<string, Row[]>>({});

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const savedRef = useRef(saved);
  savedRef.current = saved;

  // Ciudades de los tours, para sugerirlas al crear un producto nuevo. Si
  // falla no pasa nada: la ciudad se puede escribir a mano.
  const [cities, setCities] = useState<string[]>([]);

  useEffect(() => {
    fetchRateCities()
      .then((raw) => {
        const seen = new Set<string>();
        setCities(
          raw.filter((c) => {
            const k = canonCity(c);
            if (!k || seen.has(k)) return false;
            seen.add(k);
            return true;
          }),
        );
      })
      .catch(() => setCities([]));
  }, []);

  // ── Cargar ─────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    fetchOperatorRates(providerId)
      .then((map) => {
        if (cancelled) return;
        const next: Record<string, Row[]> = {};
        for (const [id, rates] of Object.entries(map))
          next[id] = rates.map(toRow);
        setSaved(next);
        setDraft({});
      })
      .catch((err) => {
        console.error("Error cargando las tarifas:", err);
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "No se pudieron cargar las tarifas.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [providerId, reloadKey]);

  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 2500);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  // ── Filas y cambios pendientes ─────────────────────────────────────────
  const ops = useMemo(
    () => [...operators].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [operators],
  );

  const rowsOf = (id: string): Row[] => draft[id] ?? saved[id] ?? [];

  // Productos nuevos ya guardados en este proveedor, para reutilizarlos en
  // otros operadores sin volver a escribirlos.
  const customs = useMemo<CustomOption[]>(() => {
    const map = new Map<string, CustomOption>();
    for (const rows of Object.values(saved)) {
      for (const r of rows) {
        if (r.product !== "city" || !r.city.trim()) continue;
        const c = { city: r.city, tourType: r.tourType };
        map.set(customValue(c), c);
      }
    }
    return [...map.values()].sort((a, b) =>
      customLabel(a).localeCompare(customLabel(b), "es"),
    );
  }, [saved]);

  const changes = useMemo(
    () =>
      ops
        .filter(
          (o) =>
            draft[o.id] &&
            signature(draft[o.id]) !== signature(saved[o.id] ?? []),
        )
        .map((o) => o.id),
    [ops, draft, saved],
  );
  const changedIds = useMemo(() => new Set(changes), [changes]);

  useEffect(() => {
    onDirtyChange?.(changes.length > 0);
  }, [changes.length, onDirtyChange]);

  // ── Acciones ───────────────────────────────────────────────────────────
  function edit(id: string, fn: (rows: Row[]) => Row[]) {
    if (saving) return;
    setSaveError(null);
    setJustSaved(false);
    setDraft((prev) => ({
      ...prev,
      [id]: fn(prev[id] ?? savedRef.current[id] ?? []),
    }));
  }

  const patchRow = (id: string, key: string, p: Partial<Row>) =>
    edit(id, (rows) => rows.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const addRow = (id: string) =>
    edit(id, (rows) => {
      const used = new Set(
        rows.filter((r) => !r.invoiced).map((r) => r.product),
      );
      const product =
        (
          ["brujas", "gante", "two_cities", "night", "any"] as RateProduct[]
        ).find((p) => !used.has(p)) ?? "brujas";
      return [
        ...rows,
        {
          key: newKey(),
          product,
          invoiced: false,
          price: "",
          guide: "",
          city: "",
          tourType: "",
        },
      ];
    });

  const removeRow = (id: string, key: string) =>
    edit(id, (rows) => rows.filter((r) => r.key !== key));

  function discard() {
    if (saving) return;
    setDraft({});
    setSaveError(null);
  }

  async function confirm() {
    if (changes.length === 0 || saving) return;

    const payload: OperatorRatesChange[] = [];
    for (const id of changes) {
      const name = ops.find((o) => o.id === id)?.name ?? "";
      const rows = draft[id];
      const problem = validate(name, rows);
      if (problem) return setSaveError(problem);
      payload.push({
        operator_id: id,
        rates: rows.map((r) => ({
          product: r.product,
          invoiced: r.invoiced,
          price: num(r.price),
          guide_pay: guideOf(r),
          city: r.product === "city" ? r.city.trim() : null,
          tour_type: r.product === "city" ? r.tourType.trim() || null : null,
        })),
      });
    }

    setSaving(true);
    setSaveError(null);
    try {
      await saveOperatorRates(payload);
      setSaved((prev) => {
        const next = { ...prev };
        for (const id of changes) next[id] = draft[id];
        return next;
      });
      setDraft({});
      setJustSaved(true);
    } catch (err) {
      console.error("Error guardando las tarifas:", err);
      setSaveError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  }

  return {
    loading,
    loadError,
    saveError,
    saving,
    justSaved,
    cities,
    ops,
    rowsOf,
    customs,
    changedIds,
    changeCount: changes.length,
    patchRow,
    addRow,
    removeRow,
    discard,
    confirm,
    reload: () => setReloadKey((k) => k + 1),
  };
}
