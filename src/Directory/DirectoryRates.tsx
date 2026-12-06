import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import {
  fetchOperatorRates,
  fetchRateCities,
  saveOperatorRates,
  type DirectoryItem,
  type OperatorRate,
  type OperatorRatesChange,
  type RateProduct,
} from "./Services/Directory.adapter";
// Ajusta la ruta a donde esté BillingRules.ts
import { canonCity } from "../Billing/BillingRules";

// Los seis productos de siempre. El producto nuevo ("city") no sale aquí: se
// crea con "+ Nuevo producto" y, una vez guardado, aparece en la lista.
const PRODUCTS: { value: RateProduct; label: string }[] = [
  { value: "brujas", label: "Brujas" },
  { value: "gante", label: "Gante" },
  { value: "two_cities", label: "2 ciudades (Gante + Brujas)" },
  { value: "night", label: "Nocturna Brujas" },
  { value: "any", label: "Cualquiera" },
  { value: "radio", label: "Alquiler de radio (por radio)" },
];

const DEFAULT_RADIO_PRICE = 2;

// Valores especiales del desplegable de producto.
const NEW_PRODUCT = "__new__";
const CURRENT_PRODUCT = "__current__";

interface Row {
  key: string;
  product: RateProduct;
  invoiced: boolean;
  price: string;
  guide: string;
  /** Solo en product "city". */
  city: string;
  /** Solo en product "city" (opcional). */
  tourType: string;
}

interface CustomOption {
  city: string;
  tourType: string;
}

const customLabel = (c: CustomOption) =>
  c.tourType ? `${c.city} · ${c.tourType}` : c.city;
const customValue = (c: CustomOption) => `c:${c.city}|${c.tourType}`;

const num = (s: string) => Number(s.trim().replace(",", "."));
const eur = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    n,
  );

let uid = 0;
const newKey = () => `r${++uid}`;

// En factura y en radio, el guía recibe lo mismo que el importe.
const mirrors = (r: Row) => r.invoiced;
const guideOf = (r: Row) => (mirrors(r) ? num(r.price) : num(r.guide));

function commissionText(r: Row): string {
  if (r.invoiced) return "—";
  const price = num(r.price);
  const guide = num(r.guide);
  if (!r.price.trim() || !r.guide.trim()) return "";
  if (!Number.isFinite(price) || !Number.isFinite(guide)) return "";
  return eur(price - guide);
}

const toRow = (r: OperatorRate): Row => ({
  key: newKey(),
  product: r.product,
  invoiced: r.invoiced,
  price: String(r.price),
  guide: String(r.guide_pay),
  city: r.city ?? "",
  tourType: r.tour_type ?? "",
});

const signature = (rows: Row[]) =>
  JSON.stringify(
    rows.map((r) => [
      r.product,
      r.invoiced,
      num(r.price),
      guideOf(r),
      r.city.trim().toLowerCase(),
      r.tourType.trim().toLowerCase(),
    ]),
  );

function validate(name: string, rows: Row[]): string | null {
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.product === "city" && !r.city.trim()) {
      return `${name}: una tarifa nueva necesita ciudad.`;
    }

    const price = num(r.price);
    if (!r.price.trim() || !Number.isFinite(price) || price <= 0) {
      return `${name}: cada tarifa necesita un importe mayor que 0.`;
    }
    if (!mirrors(r) && !r.guide.trim()) {
      return `${name}: falta el pago al guía en una tarifa en efectivo.`;
    }
    const guide = guideOf(r);
    if (!Number.isFinite(guide) || guide < 0 || guide > price) {
      return `${name}: el pago al guía debe estar entre 0 y el importe cobrado.`;
    }

    const k = `${r.product}|${r.invoiced}|${r.city.trim().toLowerCase()}|${r.tourType.trim().toLowerCase()}`;
    if (seen.has(k)) {
      const label =
        r.product === "city"
          ? customLabel(r)
          : (PRODUCTS.find((p) => p.value === r.product)?.label ?? r.product);
      return `${name}: hay dos tarifas iguales (${label}, ${r.invoiced ? "Factura" : "Efectivo"}).`;
    }
    seen.add(k);
  }
  return null;
}

// ─── PIEZAS REUTILIZABLES ─────────────────────────────────────────────────────

// Efectivo = verde, Factura = amarillo (mismos colores que los badges de Billing).
function CobroToggle({
  invoiced,
  locked,
  disabled,
  onChange,
}: {
  invoiced: boolean;
  locked?: boolean;
  disabled?: boolean;
  onChange: (invoiced: boolean) => void;
}) {
  if (locked) {
    return (
      <span className="badge badge-success h-8 px-3 text-xs font-semibold">
        Efectivo
      </span>
    );
  }

  const base =
    "rounded-lg px-3 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-50";
  const idle = "text-base-content/50 hover:text-base-content";

  return (
    <div
      className="inline-flex shrink-0 gap-1 rounded-xl bg-base-200 p-1"
      role="group"
      aria-label="Tipo de cobro"
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={!invoiced}
        onClick={() => onChange(false)}
        className={`${base} ${!invoiced ? "bg-success text-success-content shadow-sm" : idle}`}
      >
        Efectivo
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={invoiced}
        onClick={() => onChange(true)}
        className={`${base} ${invoiced ? "bg-warning text-warning-content shadow-sm" : idle}`}
      >
        Factura
      </button>
    </div>
  );
}

// Desplegable de producto: "+ Nuevo producto" primero, luego los productos
// nuevos ya guardados (ciudad + tipo) y debajo los de siempre. Si la fila es
// un producto nuevo, enseña además los campos de ciudad y tipo.
function ProductCell({
  row,
  customs,
  disabled,
  onPatch,
}: {
  row: Row;
  customs: CustomOption[];
  disabled?: boolean;
  onPatch: (patch: Partial<Row>) => void;
}) {
  const isCity = row.product === "city";
  const others = customs.filter(
    (c) => !(isCity && customValue(c) === customValue(row)),
  );

  function onChange(v: string) {
    if (v === CURRENT_PRODUCT) return;
    if (v === NEW_PRODUCT) {
      onPatch({ product: "city", city: "", tourType: "" });
    } else if (v.startsWith("c:")) {
      const c = customs.find((x) => customValue(x) === v);
      if (c) onPatch({ product: "city", city: c.city, tourType: c.tourType });
    } else {
      onPatch({ product: v as RateProduct, city: "", tourType: "" });
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <select
        className="select select-bordered h-11 w-full text-base md:h-9 md:min-h-0 md:text-sm"
        value={isCity ? CURRENT_PRODUCT : row.product}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Producto"
      >
        <option value={NEW_PRODUCT}>+ Nuevo producto</option>
        {isCity && (
          <option value={CURRENT_PRODUCT}>
            {row.city.trim() ? customLabel(row) : "Nuevo producto (sin ciudad)"}
          </option>
        )}
        {others.map((c) => (
          <option key={customValue(c)} value={customValue(c)}>
            {customLabel(c)}
          </option>
        ))}
        {PRODUCTS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>

      {isCity && (
        <div className="grid grid-cols-2 gap-1.5">
          <input
            list="rate-cities"
            className="input input-bordered h-9 min-h-0 text-sm"
            placeholder="Ciudad"
            value={row.city}
            disabled={disabled}
            onChange={(e) => onPatch({ city: e.target.value })}
            aria-label="Ciudad"
          />
          <input
            className="input input-bordered h-9 min-h-0 text-sm"
            placeholder="Tipo (opcional): 8h, 10h…"
            value={row.tourType}
            disabled={disabled}
            onChange={(e) => onPatch({ tourType: e.target.value })}
            aria-label="Tipo de tour"
          />
        </div>
      )}
    </div>
  );
}

function MoneyInput({
  value,
  disabled,
  label,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  label: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      className="input input-bordered h-11 w-full text-right text-base md:h-9 md:min-h-0 md:max-w-[7rem] md:text-sm"
      placeholder="0"
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

interface DirectoryRatesProps {
  /** null = operadores que están en "Sin proveedor". */
  providerId: string | null;
  /** Operadores de este proveedor (los nombres vienen del Directorio). */
  operators: DirectoryItem[];
  /** Avisa de si hay cambios sin confirmar (para marcarlo en la pestaña). */
  onDirtyChange?: (dirty: boolean) => void;
}

// Tarifas de cada operador: una fila por tarifa (producto, cobro, cobrar, pago
// al guía y comisión). El alquiler de radio es una fila más. Los cambios son un
// borrador hasta pulsar "Confirmar cambios". En móvil cada operador es una
// tarjeta; desde `md` es una tabla.
export default function DirectoryRates({
  providerId,
  operators,
  onDirtyChange,
}: DirectoryRatesProps) {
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

  // ── Render ─────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-base-content/50">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando tarifas...
      </div>
    );
  }

  // Sin lectura no se enseña la tabla: confirmar sobrescribiría tarifas reales.
  if (loadError) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-error/20 bg-error/5 px-3 py-3 text-xs text-error">
        <span>{loadError}</span>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="btn btn-xs btn-ghost text-error"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const addButton = (id: string) => (
    <button
      type="button"
      className="btn btn-ghost btn-xs gap-1 px-1 text-primary"
      disabled={saving}
      onClick={() => addRow(id)}
    >
      <Plus size={12} />
      Tarifa
    </button>
  );

  const cardShell =
    "rounded-2xl border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white";

  return (
    <div className="flex flex-col gap-3">
      {/* Sugerencias de ciudad para "+ Nuevo producto" */}
      <datalist id="rate-cities">
        {cities.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <p className="px-1 text-xs leading-relaxed text-base-content/60">
        Una fila por tarifa, por guía. <b>Efectivo</b>: el guía cobra el
        importe, se queda su parte y entrega la comisión. <b>Factura</b>: se
        factura al operador y el guía recibe el importe completo. Un operador
        sin tarifas sale como "Sin tarifa" en facturación. Si un operador no
        tiene fila de radio, se cobran {eur(DEFAULT_RADIO_PRICE)} por radio. Con{" "}
        <b>+ Nuevo producto</b> puedes crear una tarifa por ciudad y, si hace
        falta, por tipo (por ejemplo 8h o 10h). Si un tour no tiene tarifa para
        su tipo, se usa la de su ciudad.
      </p>

      {ops.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-base-content/15 p-4 text-center text-xs text-base-content/40">
          Sin operadores.
        </p>
      ) : (
        <>
          {/* ── Escritorio: tabla ───────────────────────────────────── */}
          <div className={`hidden md:block ${cardShell} overflow-hidden`}>
            <table className="table w-full">
              <thead>
                <tr className="bg-base-200/50 text-[11px] uppercase tracking-wide text-base-content/50">
                  <th className="w-[16%] font-semibold">Operador</th>
                  <th className="w-[26%] font-semibold">Producto</th>
                  <th className="w-[20%] font-semibold">Cobro</th>
                  <th className="text-right font-semibold">Cobrar (€)</th>
                  <th className="text-right font-semibold">Pago guía (€)</th>
                  <th className="text-right font-semibold">Comisión</th>
                  <th className="w-10" />
                </tr>
              </thead>

              <tbody>
                {ops.map((op) => {
                  const list = rowsOf(op.id);
                  const bg = changedIds.has(op.id) ? "bg-primary/5" : "";

                  const nameCell = (rowSpan: number) => (
                    <td rowSpan={rowSpan} className="align-top">
                      <div className="text-sm font-semibold">{op.name}</div>
                      <div className="mt-1">{addButton(op.id)}</div>
                    </td>
                  );

                  if (list.length === 0) {
                    return (
                      <tr
                        key={op.id}
                        className={`border-t border-base-content/10 ${bg}`}
                      >
                        {nameCell(1)}
                        <td colSpan={6}>
                          <span className="badge badge-ghost badge-sm">
                            Sin tarifa
                          </span>
                        </td>
                      </tr>
                    );
                  }

                  return list.map((r, i) => (
                    <tr
                      key={r.key}
                      className={`${i === 0 ? "border-t border-base-content/10" : ""} ${bg}`}
                    >
                      {i === 0 && nameCell(list.length)}

                      <td>
                        <ProductCell
                          row={r}
                          customs={customs}
                          disabled={saving}
                          onPatch={(patch) => patchRow(op.id, r.key, patch)}
                        />
                      </td>

                      <td>
                        <CobroToggle
                          invoiced={r.invoiced}
                          disabled={saving}
                          onChange={(invoiced) =>
                            patchRow(op.id, r.key, { invoiced })
                          }
                        />
                      </td>

                      <td className="text-right">
                        <div className="flex justify-end">
                          <MoneyInput
                            value={r.price}
                            disabled={saving}
                            label="Importe cobrado"
                            onChange={(price) =>
                              patchRow(op.id, r.key, { price })
                            }
                          />
                        </div>
                      </td>

                      <td className="text-right">
                        <div className="flex justify-end">
                          <MoneyInput
                            value={mirrors(r) ? r.price : r.guide}
                            disabled={saving || mirrors(r)}
                            label="Pago al guía"
                            onChange={(guide) =>
                              patchRow(op.id, r.key, { guide })
                            }
                          />
                        </div>
                      </td>

                      <td className="text-right text-sm text-base-content/70">
                        {commissionText(r)}
                      </td>

                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs btn-square text-error"
                          disabled={saving}
                          onClick={() => removeRow(op.id, r.key)}
                          aria-label="Quitar tarifa"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>

          {/* ── Móvil: una tarjeta por operador ─────────────────────── */}
          <div className="flex flex-col gap-3 md:hidden">
            {ops.map((op) => {
              const list = rowsOf(op.id);
              return (
                <div
                  key={op.id}
                  className={`${cardShell} p-3 ${
                    changedIds.has(op.id) ? "ring-1 ring-primary/40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold">
                      {op.name}
                    </span>
                    {addButton(op.id)}
                  </div>

                  {list.length === 0 ? (
                    <span className="badge badge-ghost badge-sm mt-2">
                      Sin tarifa
                    </span>
                  ) : (
                    <div className="mt-3 flex flex-col gap-3">
                      {list.map((r) => {
                        const radio = r.product === "radio";
                        const commission = commissionText(r);
                        return (
                          <div
                            key={r.key}
                            className="flex flex-col gap-2.5 rounded-xl bg-base-200/50 p-3"
                          >
                            <ProductCell
                              row={r}
                              customs={customs}
                              disabled={saving}
                              onPatch={(patch) => patchRow(op.id, r.key, patch)}
                            />

                            <div className="flex items-center justify-between gap-2">
                              <CobroToggle
                                invoiced={r.invoiced}
                                disabled={saving}
                                onChange={(invoiced) =>
                                  patchRow(op.id, r.key, { invoiced })
                                }
                              />
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-square text-error"
                                disabled={saving}
                                onClick={() => removeRow(op.id, r.key)}
                                aria-label="Quitar tarifa"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <label className="flex flex-col gap-1">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-base-content/50">
                                  {radio ? "Precio por radio" : "Cobrar (€)"}
                                </span>
                                <MoneyInput
                                  value={r.price}
                                  disabled={saving}
                                  label="Importe cobrado"
                                  onChange={(price) =>
                                    patchRow(op.id, r.key, { price })
                                  }
                                />
                              </label>

                              <label className="flex flex-col gap-1">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-base-content/50">
                                  Pago guía (€)
                                </span>
                                <MoneyInput
                                  value={mirrors(r) ? r.price : r.guide}
                                  disabled={saving || mirrors(r)}
                                  label="Pago al guía"
                                  onChange={(guide) =>
                                    patchRow(op.id, r.key, { guide })
                                  }
                                />
                              </label>
                            </div>

                            {commission && (
                              <p className="text-xs text-base-content/60">
                                Comisión:{" "}
                                <span className="font-bold text-base-content/80">
                                  {commission}
                                </span>
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {saveError && (
        <div className="rounded-2xl border border-error/20 bg-error/5 px-3 py-2 text-xs text-error">
          {saveError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="w-full px-1 text-xs text-base-content/50 sm:mr-auto sm:w-auto">
          {changes.length > 0 ? (
            `${changes.length} ${
              changes.length === 1
                ? "operador con cambios sin guardar"
                : "operadores con cambios sin guardar"
            }`
          ) : justSaved ? (
            <span className="inline-flex items-center gap-1 font-semibold text-success">
              <Check className="h-3.5 w-3.5" />
              Cambios guardados
            </span>
          ) : null}
        </span>

        <button
          type="button"
          onClick={discard}
          disabled={changes.length === 0 || saving}
          className="btn btn-sm btn-ghost flex-1 rounded-xl sm:flex-none"
        >
          Descartar
        </button>

        <button
          type="button"
          onClick={() => void confirm()}
          disabled={changes.length === 0 || saving}
          className="btn btn-sm btn-primary flex-1 rounded-xl sm:flex-none"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Confirmar cambios
        </button>
      </div>
    </div>
  );
}
