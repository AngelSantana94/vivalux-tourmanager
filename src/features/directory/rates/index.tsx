import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import type { DirectoryItem } from "../services/directory.types";
import { CobroToggle } from "./CobroToggle";
import { DEFAULT_RADIO_PRICE } from "./constants";
import { MoneyInput } from "./MoneyInput";
import { ProductCell } from "./ProductCell";
import { commissionText, eur, mirrors } from "./rateRow";
import { useOperatorRates } from "./useOperatorRates";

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
  const {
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
    changeCount,
    patchRow,
    addRow,
    removeRow,
    discard,
    confirm,
    reload,
  } = useOperatorRates(providerId, operators, onDirtyChange);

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
          onClick={() => reload()}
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
          {changeCount > 0 ? (
            `${changeCount} ${
              changeCount === 1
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
          disabled={changeCount === 0 || saving}
          className="btn btn-sm btn-ghost flex-1 rounded-xl sm:flex-none"
        >
          Descartar
        </button>

        <button
          type="button"
          onClick={() => void confirm()}
          disabled={changeCount === 0 || saving}
          className="btn btn-sm btn-primary flex-1 rounded-xl sm:flex-none"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Confirmar cambios
        </button>
      </div>
    </div>
  );
}
