import { ChevronDown, Languages, MapPin } from "lucide-react";
import LanguageFlag, {
  LANGUAGE_OPTIONS,
  hasLanguageFlag,
} from "../../../../shared/ui/LanguageFlag";
import type { AddTourForm } from "./useAddTourForm";

export default function PlaceFields({ state }: { state: AddTourForm }) {
  const { form, setForm, languageLocked, languageValue } = state;

  return (
    <>
      {/* CIUDAD */}
      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <MapPin size={14} />
          Ciudad
        </label>

        <input
          type="text"
          value={form.city}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              city: e.target.value,
            }))
          }
          placeholder="Ciudad"
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />
      </div>

      {/* PUNTO DE ENCUENTRO */}
      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <MapPin size={14} />
          Punto de encuentro
        </label>

        <input
          type="text"
          value={form.meeting_point}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              meeting_point: e.target.value,
            }))
          }
          placeholder="Punto de encuentro"
          className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
        />
      </div>

      {/* IDIOMA */}
      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <Languages size={14} />
          Idioma del tour
          {hasLanguageFlag(languageValue) && (
            <span className="ml-1 inline-flex h-3.5 w-3.5 shrink-0 overflow-hidden rounded-full">
              <LanguageFlag
                language={languageValue}
                className="h-full w-full"
                cover
                max={1}
              />
            </span>
          )}
        </label>

        <select
          value={languageValue}
          disabled={languageLocked}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              language: e.target.value,
            }))
          }
          className="select select-bordered w-full min-h-12 rounded-xl bg-base-100"
        >
          {LANGUAGE_OPTIONS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        {languageLocked && (
          <p className="mt-1.5 text-[11px] text-base-content/50">
            Los tours de Visolume son siempre en español.
          </p>
        )}
      </div>

      {/* ESTADO */}
      <div>
        <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
          <ChevronDown size={14} />
          Estado
        </label>

        <select
          value={form.status}
          onChange={(e) =>
            setForm((current) => ({
              ...current,
              status: e.target.value,
            }))
          }
          className="select select-bordered w-full min-h-12 rounded-xl bg-base-100"
        >
          <option value="Pendiente">Pendiente</option>
          <option value="Confirmado">Confirmado</option>
          <option value="Cancelado">Cancelado</option>
          <option value="Finalizado">Finalizado</option>
        </select>
      </div>
    </>
  );
}
