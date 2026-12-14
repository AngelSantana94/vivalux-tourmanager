import { useTranslation } from "react-i18next";
import { OPCION_NUEVA, SURFACE } from "./constants";

export default function VoucherComboBox({
  label,
  valorLibre,
  onChangeLibre,
  modoNuevo,
  onVolverALista,
  opciones,
  onSeleccionar,
  autoFocus = false,
}: {
  label: string;
  valorLibre: string;
  onChangeLibre: (valor: string) => void;
  modoNuevo: boolean;
  onVolverALista: () => void;
  opciones: string[];
  onSeleccionar: (valor: string) => void;
  /** Enfoca el campo al pasar a escribir una opción nueva. */
  autoFocus?: boolean;
}) {
  const { t } = useTranslation("billing");

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
        {label}
      </span>

      {modoNuevo ? (
        <div className="flex flex-col gap-1">
          <input
            type="text"
            value={valorLibre}
            onChange={(e) => onChangeLibre(e.target.value)}
            className={`input input-bordered w-full ${SURFACE}`}
            autoFocus={autoFocus}
          />

          {opciones.length > 0 && (
            <button
              type="button"
              onClick={onVolverALista}
              className="self-start text-xs opacity-50 hover:opacity-90 underline"
            >
              {t("vouchers.actions.chooseFromList")}
            </button>
          )}
        </div>
      ) : (
        <select
          value={valorLibre || ""}
          onChange={(e) => onSeleccionar(e.target.value)}
          className={`select select-bordered w-full ${SURFACE}`}
        >
          <option value="" disabled>
            {t("vouchers.actions.selectOption")}
          </option>

          {opciones.map((op) => (
            <option key={op} value={op}>
              {op}
            </option>
          ))}

          <option value={OPCION_NUEVA}>+ {t("vouchers.actions.addNew")}</option>
        </select>
      )}
    </label>
  );
}
