import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Compass, X } from "lucide-react";
import {
  PROVIDER_SWATCHES,
  createProvider,
  gradientCss,
  hasAgendaColors,
  providerCardStyle,
  providerColor,
  setProviderColor,
} from "../../../shared/domain/tours";
import { renameDirectoryItem } from "../services/directory.adapter";
import {
  asHex,
  makeTarget,
  savedGradient,
  signature,
  swatchBg,
  type Target,
} from "./colorTarget";
import { SampleCard } from "./SampleCard";
import { Segmented } from "./Segmented";
import { SwatchGrid } from "./SwatchGrid";

// Modal para crear un proveedor (provider = null) o editar su nombre y color
// (lápiz de Directorio).
//  · Cada color puede ser SÓLIDO o DEGRADADO de 2 o 3 colores.
//  · Si el proveedor tiene dos colores (Bespoke: agenda de Brujas y de Bruselas)
//    aparece un selector para elegir cuál de las dos se cambia.
//  · Debajo hay tarjetas de muestra que se actualizan al instante.
//  · Sólido = como hasta ahora (en Bruselas, con su fundido rosa).

export interface EditableProvider {
  id: string;
  name: string;
  color?: string | null;
  /** Segundo color (agenda de Bruselas). null = usa el principal. */
  colorBruselas?: string | null;
  /** Degradado de Brujas (2-3 colores) o null = sólido. */
  gradient?: string[] | null;
  /** Degradado de Bruselas o null = sólido. */
  gradientBruselas?: string[] | null;
}

export default function ProviderEditModal({
  provider,
  onClose,
  onSaved,
}: {
  /** null = crear un proveedor nuevo */
  provider: EditableProvider | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const creating = provider === null;

  const baseMain = (
    asHex(provider?.color) ??
    (provider ? providerColor(provider.id) : PROVIDER_SWATCHES[0].hex)
  ).toUpperCase();
  const baseBr = asHex(provider?.colorBruselas) ?? baseMain;

  const initial = useMemo(
    () => ({
      brujas: makeTarget(baseMain, provider?.gradient ?? null),
      bruselas: makeTarget(
        baseBr,
        provider?.colorBruselas
          ? (provider?.gradientBruselas ?? null)
          : (provider?.gradient ?? null),
      ),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [name, setName] = useState(provider?.name ?? "");
  const [brujas, setBrujas] = useState<Target>(initial.brujas);
  const [bruselas, setBruselas] = useState<Target>(initial.bruselas);
  const [agenda, setAgenda] = useState<"brujas" | "bruselas">("brujas");
  const [stop, setStop] = useState(0); // punto del degradado que se está editando
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = name.trim();
  const dual = hasAgendaColors(trimmed) || !!asHex(provider?.colorBruselas);
  const editingBr = dual && agenda === "bruselas";
  const target = editingBr ? bruselas : brujas;
  const setTarget = editingBr ? setBruselas : setBrujas;

  // Si se reduce a 2 colores mientras se edita el 3.º, se vuelve al 2.º.
  const activeStop = target.gradient ? Math.min(stop, target.count - 1) : 0;
  const color = target.stops[activeStop];

  function patchTarget(p: Partial<Target>) {
    setTarget({ ...target, ...p });
  }
  function setColor(hex: string) {
    const stops = [...target.stops] as Target["stops"];
    stops[activeStop] = hex;
    patchTarget({ stops });
  }

  const nameChanged = !creating && trimmed !== provider.name;
  const colorChanged =
    signature(brujas) !== signature(initial.brujas) ||
    (dual && signature(bruselas) !== signature(initial.bruselas));
  const canSave =
    !saving && trimmed.length > 0 && (creating || nameChanged || colorChanged);

  const isCustom = useMemo(
    () => !PROVIDER_SWATCHES.some((s) => s.hex.toUpperCase() === color),
    [color],
  );
  const colorLabel =
    PROVIDER_SWATCHES.find((s) => s.hex.toUpperCase() === color)?.name ??
    "Personalizado";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      let id = provider?.id ?? null;
      if (creating) id = await createProvider(trimmed);
      else if (nameChanged) await renameDirectoryItem("provider", id!, trimmed);

      if (id && (creating || colorChanged)) {
        await setProviderColor(
          id,
          brujas.stops[0],
          "brujas",
          savedGradient(brujas),
        );
        if (dual) {
          await setProviderColor(
            id,
            bruselas.stops[0],
            "bruselas",
            savedGradient(bruselas),
          );
        }
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
      setSaving(false);
    }
  }

  const previewName = trimmed || provider?.name || "Proveedor";
  // Bruselas: si el proveedor tiene un solo color, la muestra de Bruselas usa el mismo.
  const brTarget = dual ? bruselas : brujas;
  const headerBg = target.gradient
    ? gradientCss(target.stops.slice(0, target.count))
    : target.stops[0];

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex md:items-center md:justify-center md:p-6 bg-black/50 backdrop-blur-[2px]"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={creating ? "Añadir proveedor" : "Editar proveedor"}
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-col w-full h-full md:h-auto md:max-h-[92vh] md:max-w-md bg-base-100 [html[data-theme='light']_&]:bg-white md:rounded-3xl shadow-2xl overflow-y-auto"
      >
        {/* Cabecera */}
        <div className="flex items-center gap-3 px-6 pt-6 pb-2">
          <span
            className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 transition-[background]"
            style={{ background: headerBg }}
          >
            <Compass size={18} />
          </span>
          <h3 className="text-lg font-extrabold flex-1">
            {creating ? "Añadir proveedor" : "Editar proveedor"}
          </h3>
          <button
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            className="cursor-pointer w-10 h-10 rounded-full flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-base-content/10 transition"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-6 px-6 pt-4 pb-6 flex-1">
          {/* Nombre */}
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-50">
              Nombre
            </span>
            <input
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              className="input input-bordered w-full rounded-xl"
              maxLength={80}
            />
          </label>

          {/* Color */}
          <div className="flex flex-col gap-3">
            {dual && (
              <Segmented
                label="Agenda"
                value={agenda}
                onChange={(v) => {
                  setAgenda(v);
                  setStop(0);
                }}
                options={[
                  {
                    value: "brujas",
                    label: "Agenda Brujas",
                    dot: swatchBg(brujas),
                  },
                  {
                    value: "bruselas",
                    label: "Agenda Bruselas",
                    dot: swatchBg(bruselas),
                  },
                ]}
              />
            )}

            <Segmented
              label="Tipo de color"
              value={target.gradient ? "gradient" : "solid"}
              onChange={(v) => {
                patchTarget({ gradient: v === "gradient" });
                setStop(0);
              }}
              options={[
                { value: "solid", label: "Sólido" },
                { value: "gradient", label: "Degradado" },
              ]}
            />

            {target.gradient && (
              <div className="flex flex-col gap-3 rounded-2xl bg-base-content/5 p-3">
                <Segmented
                  label="Número de colores"
                  value={String(target.count)}
                  onChange={(v) => patchTarget({ count: v === "3" ? 3 : 2 })}
                  options={[
                    { value: "2", label: "2 colores" },
                    { value: "3", label: "3 colores" },
                  ]}
                />

                {/* Barra del degradado + puntos para elegir cuál se edita */}
                <div className="flex flex-col gap-2">
                  <div
                    className="h-7 rounded-full ring-1 ring-black/10 transition-[background]"
                    style={{
                      background: gradientCss(
                        target.stops.slice(0, target.count),
                        90,
                      ),
                    }}
                  />
                  <div className="flex items-center gap-2">
                    {target.stops.slice(0, target.count).map((c, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setStop(i)}
                        aria-label={`Color ${i + 1}`}
                        aria-pressed={activeStop === i}
                        className={[
                          "cursor-pointer flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-full text-xs font-semibold transition",
                          activeStop === i
                            ? "bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm ring-1 ring-base-content/30"
                            : "opacity-70 hover:opacity-100",
                        ].join(" ")}
                      >
                        <span
                          className="w-6 h-6 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: c }}
                        />
                        {i + 1}
                      </button>
                    ))}
                    <span className="text-[11px] opacity-50 ml-auto">
                      Elige el punto y luego su color
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-50">
                {[
                  "Color",
                  target.gradient ? String(activeStop + 1) : null,
                  dual ? (editingBr ? "· Bruselas" : "· Brujas") : null,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </span>
              <span className="text-xs opacity-60 tabular-nums">
                {colorLabel} · {color}
              </span>
            </div>

            <SwatchGrid color={color} isCustom={isCustom} onPick={setColor} />
          </div>

          {/* Muestra */}
          <div className="flex flex-col gap-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-50">
              Así se verá
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SampleCard
                label="Brujas"
                name={previewName}
                style={providerCardStyle(
                  previewName,
                  brujas.stops[0],
                  "brujas",
                  savedGradient(brujas),
                )}
              />
              <SampleCard
                label="Bruselas"
                name={previewName}
                style={providerCardStyle(
                  previewName,
                  brTarget.stops[0],
                  "bruselas",
                  savedGradient(brTarget),
                )}
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-error">
              {error}
            </p>
          )}
        </div>

        {/* Acciones */}
        <div className="flex flex-col-reverse md:flex-row gap-2 px-6 pb-6 pt-2 sticky bottom-0 bg-inherit">
          <button
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer btn btn-ghost md:flex-1 rounded-xl h-12 md:h-10 min-h-0 border border-base-content/15"
          >
            Cancelar
          </button>
          <button
            onClick={save}
            disabled={!canSave}
            className="cursor-pointer disabled:cursor-not-allowed btn btn-primary md:flex-1 rounded-xl h-12 md:h-10 min-h-0"
          >
            {saving ? (
              <span className="loading loading-spinner loading-sm" />
            ) : creating ? (
              "Crear proveedor"
            ) : (
              "Guardar"
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
