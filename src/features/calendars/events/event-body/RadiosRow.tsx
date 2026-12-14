import { Plus, X } from "lucide-react";
import type { GuideRef } from "../../../../shared/domain/tours";
import WalkieTalkieIcon from "../../../../shared/ui/WalkieTalkieIcon";
import type { RadioDraft } from "../types";
import { ROW_BOX, ROW_LABEL } from "./constants";
import RadioGuidePicker from "./RadioGuidePicker";

// ─── FILA DE RADIOS ─────────────────────────────────────────────────────────
// Lectura:  "Radios: 40" y debajo una línea por persona ("Ana - 20 radios").
// Edición:  [cantidad] [buscador de guía] [X] por fila + "Añadir guía".
// `stock` (radios que tiene cada guía) es solo una referencia para que la
// coordinadora calcule: NO limita la cantidad que ella decide tomar.
export default function RadiosRow({
  radios,
  onChange,
  editing,
  guides,
  stock,
}: {
  radios: RadioDraft[];
  onChange: (next: RadioDraft[]) => void;
  editing: boolean;
  guides: GuideRef[];
  stock: Record<string, number>;
}) {
  const used = new Set(radios.map((r) => r.guideId).filter(Boolean));
  const candidates = guides.filter(
    (g) => (stock[g.id] ?? 0) > 0 && !used.has(g.id),
  );
  const total = radios.reduce((s, r) => s + (r.guideId ? r.quantity : 0), 0);

  const patch = (key: string, p: Partial<RadioDraft>) =>
    onChange(radios.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const canAdd =
    candidates.length > 0 && radios.every((r) => r.guideId !== null);

  return (
    <div className={ROW_BOX}>
      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-amber-100 text-amber-600">
        <WalkieTalkieIcon size={16} />
      </div>

      <span className={ROW_LABEL}>Radios</span>

      <div className="flex-1 min-w-0 flex flex-col gap-2 pt-1.5">
        {!editing ? (
          total === 0 ? (
            <span className="text-sm font-medium">—</span>
          ) : (
            <>
              <span className="text-sm font-bold">{total}</span>
              <div className="flex flex-col gap-1">
                {radios
                  .filter((r) => r.guideId)
                  .map((r) => (
                    <span key={r.key} className="text-sm font-medium">
                      {r.guideName}
                      <span className="opacity-40"> - </span>
                      <span className="font-bold">
                        {r.quantity} {r.quantity === 1 ? "radio" : "radios"}
                      </span>
                    </span>
                  ))}
              </div>
            </>
          )
        ) : (
          <>
            {radios.map((r) => {
              const has = r.guideId ? (stock[r.guideId] ?? 0) : 0;
              const exceeds = !!r.guideId && r.quantity > has;
              return (
                <div key={r.key} className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={r.quantity}
                    onChange={(e) =>
                      patch(r.key, {
                        quantity: Math.min(
                          99,
                          Math.max(1, Math.round(Number(e.target.value) || 1)),
                        ),
                      })
                    }
                    aria-label="Cantidad de radios"
                    className="input input-bordered input-sm order-1 w-20 min-h-10 rounded-xl bg-base-100 shrink-0"
                  />

                  {/* Móvil: el guía va en su propia línea (ancho completo) y la
                      X queda arriba a la derecha. Desde sm: todo en una fila. */}
                  <div className="order-3 basis-full min-w-0 sm:order-2 sm:basis-0 sm:flex-1">
                    {r.guideId ? (
                      <div className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-200/50 px-3 py-1.5">
                        <span className="min-w-0 break-words text-sm font-semibold">
                          {r.guideName}
                        </span>
                        <span
                          className={`shrink-0 text-[10px] font-bold uppercase ${
                            exceeds ? "text-amber-600" : "text-base-content/40"
                          }`}
                          title={
                            exceeds
                              ? "Pides más radios de las que tiene registradas"
                              : undefined
                          }
                        >
                          tiene {has}
                        </span>
                      </div>
                    ) : (
                      <RadioGuidePicker
                        candidates={candidates}
                        stock={stock}
                        onPick={(g) =>
                          patch(r.key, { guideId: g.id, guideName: g.name })
                        }
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onChange(radios.filter((x) => x.key !== r.key))
                    }
                    aria-label="Quitar guía de radios"
                    className="btn btn-sm btn-square btn-ghost rounded-xl border border-base-content/15 shrink-0 order-2 ml-auto sm:order-3 sm:ml-0"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!canAdd}
                onClick={() =>
                  onChange([
                    ...radios,
                    {
                      key: crypto.randomUUID(),
                      guideId: null,
                      guideName: "",
                      quantity: 1,
                    },
                  ])
                }
                className="btn btn-sm btn-outline rounded-xl gap-1.5 disabled:opacity-40"
              >
                <Plus size={14} />
                Añadir guía
              </button>

              {total > 0 && (
                <span className="text-xs font-bold text-base-content/50">
                  Total: {total}
                </span>
              )}
            </div>

            {candidates.length === 0 && radios.every((r) => r.guideId) && (
              <span className="text-[11px] text-base-content/40">
                No quedan guías con radios disponibles.
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
