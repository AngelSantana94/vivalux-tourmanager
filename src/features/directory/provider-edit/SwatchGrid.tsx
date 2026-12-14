import { Check, Plus } from "lucide-react";
import { PROVIDER_SWATCHES } from "../../../shared/domain/tours";

/** Paleta de colores + selector de color a medida. */
export function SwatchGrid({
  color,
  isCustom,
  onPick,
}: {
  color: string;
  isCustom: boolean;
  onPick: (hex: string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Color del proveedor"
      className="grid grid-cols-7 gap-2.5"
    >
      {PROVIDER_SWATCHES.map((s) => {
        const hex = s.hex.toUpperCase();
        const selected = hex === color;
        return (
          <button
            key={hex}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={s.name}
            title={s.name}
            onClick={() => onPick(hex)}
            className={[
              "cursor-pointer aspect-square rounded-full flex items-center justify-center text-white transition-all",
              "hover:scale-110 active:scale-95",
              selected
                ? "ring-2 ring-offset-2 ring-offset-base-100 ring-base-content/70 scale-105"
                : "ring-1 ring-black/10",
            ].join(" ")}
            style={{ backgroundColor: s.hex }}
          >
            {selected && <Check size={16} strokeWidth={3.5} />}
          </button>
        );
      })}

      {/* Color a medida: el selector del sistema va encima, invisible */}
      <div
        role="radio"
        aria-checked={isCustom}
        aria-label="Color personalizado"
        title="Personalizado"
        className={[
          "relative cursor-pointer aspect-square rounded-full flex items-center justify-center text-white transition-all",
          "hover:scale-110 active:scale-95",
          isCustom
            ? "ring-2 ring-offset-2 ring-offset-base-100 ring-base-content/70 scale-105"
            : "ring-1 ring-black/10",
        ].join(" ")}
        style={{
          background: isCustom
            ? color
            : "conic-gradient(from 0deg,#DC2626,#EAB308,#059669,#0EA5E9,#4F46E5,#C026D3,#DC2626)",
        }}
      >
        {isCustom ? (
          <Check size={16} strokeWidth={3.5} />
        ) : (
          <Plus size={16} strokeWidth={3} className="drop-shadow" />
        )}
        <input
          type="color"
          value={color}
          onChange={(e) => onPick(e.target.value.toUpperCase())}
          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
          aria-label="Elegir color personalizado"
        />
      </div>
    </div>
  );
}
