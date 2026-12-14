import { Minus, Plus } from "lucide-react";
import WalkieTalkieIcon from "../../../shared/ui/WalkieTalkieIcon";
import { ORANGE_GRADIENT } from "./constants";

// ─── TOGGLE DE RADIOS + CANTIDAD ────────────────────────────────────────────
// quantity 0 = sin radios. Al activar se guarda 1; el stepper ajusta de 1 a 99.
export default function RadioControl({
  quantity,
  saving,
  align,
  onChange,
}: {
  quantity: number;
  saving: boolean;
  align: "start" | "end" | "center";
  onChange: (next: number) => void;
}) {
  const active = quantity > 0;
  const alignClass =
    align === "end"
      ? "items-end"
      : align === "center"
        ? "items-center"
        : "items-start";

  return (
    <div className={`flex flex-col gap-2 ${alignClass}`}>
      <button
        type="button"
        role="switch"
        aria-checked={active}
        aria-label="Este guía tiene radios"
        disabled={saving}
        onClick={() => onChange(active ? 0 : 1)}
        className={`flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3 text-xs font-bold transition-all active:scale-95 disabled:opacity-60 ${
          active
            ? "text-white shadow-md shadow-orange-200/60"
            : "bg-base-200 text-base-content/60 hover:text-base-content"
        }`}
        style={active ? { background: ORANGE_GRADIENT } : undefined}
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full ${
            active ? "bg-white/25" : "bg-base-content/10"
          }`}
        >
          <WalkieTalkieIcon size={14} />
        </span>
        Radios
        <span
          className={`relative h-5 w-9 rounded-full transition-colors ${
            active ? "bg-white/40" : "bg-base-content/20"
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
              active ? "left-[18px]" : "left-0.5"
            }`}
          />
        </span>
      </button>

      {active && (
        <div
          className="flex items-center gap-1 rounded-full p-1 text-white shadow-md shadow-orange-200/60"
          style={{ background: ORANGE_GRADIENT }}
        >
          <button
            type="button"
            disabled={saving || quantity <= 1}
            onClick={() => onChange(quantity - 1)}
            aria-label="Una radio menos"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 transition active:scale-90 disabled:opacity-40"
          >
            <Minus size={14} />
          </button>

          <div className="flex min-w-[3.25rem] flex-col items-center leading-none">
            <span className="text-base font-black tabular-nums">
              {quantity}
            </span>
            <span className="text-[9px] font-bold uppercase tracking-wider opacity-80">
              {quantity === 1 ? "radio" : "radios"}
            </span>
          </div>

          <button
            type="button"
            disabled={saving || quantity >= 99}
            onClick={() => onChange(quantity + 1)}
            aria-label="Una radio más"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 transition active:scale-90 disabled:opacity-40"
          >
            <Plus size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
