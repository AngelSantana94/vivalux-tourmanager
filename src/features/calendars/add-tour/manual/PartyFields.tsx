import { BriefcaseBusiness, Building2, FileSpreadsheet } from "lucide-react";
import { SHEET_OPTIONS } from "./constants";
import SearchField from "./SearchField";
import type { AddTourForm } from "./useAddTourForm";

export default function PartyFields({ state }: { state: AddTourForm }) {
  const {
    form,
    setForm,
    providers,
    providerHint,
    operatorOptions,
    choosesSheet,
    changeSheet,
  } = state;

  return (
    <>
      {/* PROVEEDOR */}
      <div>
        <SearchField
          label="Proveedor"
          icon={<Building2 size={14} />}
          value={form.provider_name}
          placeholder="Buscar o crear proveedor"
          suggestions={providers}
          // Al cambiar de proveedor, operador y guía correo dejan de
          // tener por qué pertenecerle: se vacían.
          onChange={(value) =>
            setForm((current) => ({
              ...current,
              provider_name: value,
              provider_id: null,
              tour_operator_name: "",
              tour_operator_id: null,
              tour_leader_name: "",
              tour_leader_id: null,
              tour_leader_phone: "",
            }))
          }
          onSelect={(item) =>
            setForm((current) => ({
              ...current,
              provider_id: item.id,
              provider_name: item.name,
              tour_operator_name: "",
              tour_operator_id: null,
              tour_leader_name: "",
              tour_leader_id: null,
              tour_leader_phone: "",
            }))
          }
          onCreate={() => {
            setForm((current) => ({
              ...current,
              provider_id: null,
            }));
          }}
        />

        {providerHint && (
          <p className="mt-1.5 text-[11px] text-base-content/50">
            {providerHint}
          </p>
        )}
      </div>

      {/* OPERADOR */}
      <div>
        <SearchField
          label="Operador"
          icon={<BriefcaseBusiness size={14} />}
          value={form.tour_operator_name}
          placeholder="Buscar o crear operador"
          suggestions={operatorOptions}
          // Al cambiar de operador se vacía el guía correo.
          onChange={(value) =>
            setForm((current) => ({
              ...current,
              tour_operator_name: value,
              tour_operator_id: null,
              tour_leader_name: "",
              tour_leader_id: null,
              tour_leader_phone: "",
            }))
          }
          onSelect={(item) =>
            setForm((current) => ({
              ...current,
              tour_operator_id: item.id,
              tour_operator_name: item.name,
              tour_leader_name: "",
              tour_leader_id: null,
              tour_leader_phone: "",
            }))
          }
          onCreate={() => {
            setForm((current) => ({
              ...current,
              tour_operator_id: null,
            }));
          }}
        />
      </div>

      {/* AGENDA (solo Bespoke) */}
      {choosesSheet && (
        <div className="lg:col-span-2">
          <label className="mb-2 flex items-center gap-2 text-xs font-bold text-base-content/60">
            <FileSpreadsheet size={14} />
            Agenda donde se anota el tour
          </label>

          <div className="grid grid-cols-2 gap-2">
            {SHEET_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 transition ${
                  form.sheet === option.value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-base-content/10 hover:bg-base-content/5"
                }`}
              >
                <input
                  type="radio"
                  name="tour-sheet"
                  value={option.value}
                  checked={form.sheet === option.value}
                  onChange={() => changeSheet(option.value)}
                  className="radio radio-primary radio-sm"
                />
                <span className="font-bold">{option.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
