import { Bus, Compass, Phone, Utensils } from "lucide-react";
import type { AddTourForm } from "./useAddTourForm";

export default function BruselasFields({ state }: { state: AddTourForm }) {
  const { form, setForm } = state;

  return (
    <>
      <div className="lg:col-span-2">
        <p className="border-t border-base-content/10 pt-4 text-xs font-bold uppercase tracking-wide text-base-content/45">
          Datos de Agenda Bruselas
        </p>
      </div>

      <div className="lg:col-span-2">
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Compass size={14} />
          Visita o tour
        </label>
        <textarea
          rows={2}
          value={form.visita_o_tour}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              visita_o_tour: e.target.value,
            }))
          }
          placeholder="Ej.: Visita panorámica de Bruselas"
          className="textarea textarea-bordered w-full rounded-xl bg-base-100"
        />
      </div>

      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Utensils size={14} />
          Almuerzo
        </label>
        <input
          type="text"
          value={form.almuerzo}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              almuerzo: e.target.value,
            }))
          }
          placeholder="Restaurante / hora"
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />
      </div>

      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Utensils size={14} />
          Cena
        </label>
        <input
          type="text"
          value={form.cena}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              cena: e.target.value,
            }))
          }
          placeholder="Restaurante / hora"
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />
      </div>

      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Bus size={14} />
          Transporte
        </label>
        <input
          type="text"
          value={form.transporte}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              transporte: e.target.value,
            }))
          }
          placeholder="Empresa / conductor"
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />
      </div>

      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Phone size={14} />
          Contacto transporte
        </label>
        <input
          type="text"
          value={form.contacto_transporte}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              contacto_transporte: e.target.value,
            }))
          }
          placeholder="Teléfono"
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />
      </div>
    </>
  );
}
