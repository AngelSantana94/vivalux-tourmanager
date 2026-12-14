import type { TourOption } from "./types";

interface Props {
  noGuide: boolean;
  tours: TourOption[] | null;
  selected: string;
  selectedOpt: TourOption | undefined;
  msg: { ok: boolean; text: string } | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onConfirm: () => void;
}

// Segunda pantalla del modal: elegir uno de los tours de hoy para adjuntar el voucher.
export default function AddToTourView({
  noGuide,
  tours,
  selected,
  selectedOpt,
  msg,
  busy,
  onSelect,
  onConfirm,
}: Props) {
  return (
    <div className="flex flex-col gap-4 p-4 flex-1 overflow-y-auto">
      <div>
        <h3 className="text-base font-bold">Añadir voucher al tour</h3>
        <p className="text-sm opacity-60">Tus tours de hoy</p>
      </div>

      {noGuide ? (
        <p className="text-sm opacity-70">
          Tu cuenta no está vinculada a ningún guía, así que no hay tours que
          mostrar.
        </p>
      ) : !tours ? (
        <span className="loading loading-spinner loading-sm" />
      ) : tours.length === 0 ? (
        <p className="text-sm opacity-70">No tienes tours hoy.</p>
      ) : (
        <select
          value={selected}
          onChange={(e) => onSelect(e.target.value)}
          className="select select-bordered w-full"
        >
          <option value="" disabled>
            Elige un tour
          </option>
          {tours.map((o) => (
            <option key={o.id} value={o.id} disabled={!!o.locked}>
              {o.label}
              {o.locked ? ` (${o.locked})` : ""}
            </option>
          ))}
        </select>
      )}

      {selectedOpt?.hasVoucher && (
        <p className="text-xs text-warning">
          Ya tienes un voucher en este tour. Si confirmas, se añadirá otro.
        </p>
      )}
      {msg && !msg.ok && <p className="text-sm text-red-500">{msg.text}</p>}

      <button
        onClick={onConfirm}
        disabled={!selected || busy}
        className="btn bg-base-content text-base-100 border-none disabled:opacity-30"
      >
        {busy ? (
          <span className="loading loading-spinner loading-sm" />
        ) : (
          "Confirmar"
        )}
      </button>
    </div>
  );
}
