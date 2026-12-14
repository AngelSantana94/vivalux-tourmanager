import { Hash, Tag } from "lucide-react";
import { CLUB60_OPERATOR } from "./constants";
import { club60Ids } from "./helpers";
import SearchField from "./SearchField";
import type { AddTourForm } from "./useAddTourForm";

export default function ServiceFields({ state }: { state: AddTourForm }) {
  const { form, setForm, tourTypeOptions, isClub60Tour } = state;

  return (
    <>
      {/* ID TOUR */}
      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Hash size={14} />
          ID Tour
        </label>

        <input
          type="text"
          value={form.service_id}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              service_id: e.target.value,
            }))
          }
          placeholder="Se genera automáticamente si queda vacío"
          disabled={isClub60Tour}
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />

        <p className="mt-1.5 text-[11px] text-base-content/40">
          {isClub60Tour
            ? `Club de los 60: IDs automáticos ${club60Ids(form.date).join(" y ")}`
            : "Formato automático: TM-YYYYMMDD-operador-guía"}
        </p>
      </div>

      {/* TIPO TOUR (opcional) */}
      <div>
        <SearchField
          label="Tipo de tour (opcional)"
          icon={<Tag size={14} />}
          value={form.tour_type}
          placeholder="Buscar, crear o dejar vacío"
          suggestions={tourTypeOptions}
          onChange={(value) =>
            setForm((current) => ({
              ...current,
              tour_type: value,
            }))
          }
          onSelect={(item) =>
            setForm((current) => ({
              ...current,
              tour_type: item.name,
            }))
          }
          // El tipo es texto libre: «Crear» simplemente conserva lo escrito.
          onCreate={() => {}}
        />

        {isClub60Tour && (
          <p className="mt-1.5 text-[11px] text-base-content/50">
            Club de los 60: se crearán 2 tours sin pax (como en la importación).
            Operador {CLUB60_OPERATOR} si no eliges otro.
          </p>
        )}
      </div>
    </>
  );
}
