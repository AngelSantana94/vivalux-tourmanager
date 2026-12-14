import { Minus, Plus, Users } from "lucide-react";

import type { AddTourForm } from "./useAddTourForm";

export default function PaxField({ state }: { state: AddTourForm }) {
  const { form, setForm, isClub60Tour, changePax } = state;

  return (
    <>
      {/* PAX */}
      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Users size={14} />
          Pax
          {isClub60Tour && (
            <span className="font-normal text-base-content/40">
              (no se aplica en Club de los 60)
            </span>
          )}
        </label>

        <div className="flex min-h-12 items-center rounded-xl border border-base-content/15 bg-base-100">
          <button
            type="button"
            onClick={() => changePax(-1)}
            className="btn btn-ghost btn-square btn-sm ml-1"
            disabled={form.pax <= 0}
            aria-label="Restar pax"
          >
            <Minus size={17} />
          </button>

          <input
            type="number"
            min={0}
            value={form.pax}
            onChange={(e) =>
              setForm((current) => ({
                ...current,
                pax: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className="w-full min-w-0 bg-transparent text-center text-base font-bold outline-none"
          />

          <button
            type="button"
            onClick={() => changePax(1)}
            className="btn btn-ghost btn-square btn-sm mr-1"
            aria-label="Añadir pax"
          >
            <Plus size={17} />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {[10, 20, 30, 40].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  pax: value,
                }))
              }
              className={`btn btn-xs rounded-lg ${
                form.pax === value
                  ? "btn-primary"
                  : "btn-ghost border border-base-content/10"
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
