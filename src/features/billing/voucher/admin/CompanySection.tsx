import { useTranslation } from "react-i18next";
import { SURFACE } from "../constants";
import VoucherComboBox from "../VoucherComboBox";
import Campo from "./Campo";
import Seccion from "./Seccion";
import type { CompanyForm, DatosEmpresa } from "./types";

interface Props {
  company: CompanyForm;
  modoNuevo: boolean;
  empresasConocidas: Record<string, DatosEmpresa>;
  onField: <K extends keyof CompanyForm>(
    campo: K,
    valor: CompanyForm[K],
  ) => void;
  onVolverALista: () => void;
  onSeleccionarEmpresa: (valor: string) => void;
}

// Bloque TO: empresa (de la lista o nueva) y sus datos fiscales.
export default function CompanySection({
  company,
  modoNuevo,
  empresasConocidas,
  onField,
  onVolverALista,
  onSeleccionarEmpresa,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <Seccion titulo={t("vouchers.sections.to")}>
      <VoucherComboBox
        label={t("vouchers.to.company")}
        valorLibre={company.empresa}
        onChangeLibre={(v) => onField("empresa", v)}
        modoNuevo={modoNuevo}
        onVolverALista={onVolverALista}
        opciones={Object.keys(empresasConocidas).sort((a, b) =>
          a.localeCompare(b),
        )}
        onSeleccionar={onSeleccionarEmpresa}
      />

      <Campo
        label={t("vouchers.to.businessNameOptional")}
        value={company.razonSocial}
        onChange={(v) => onField("razonSocial", v)}
      />

      <Campo
        label={t("vouchers.to.address")}
        value={company.direccion}
        onChange={(v) => onField("direccion", v)}
      />

      <div className="grid grid-cols-2 gap-4">
        <Campo
          label={t("vouchers.to.city")}
          value={company.ciudad}
          onChange={(v) => onField("ciudad", v)}
        />

        <Campo
          label={t("vouchers.to.postalCode")}
          value={company.codigoPostal}
          onChange={(v) => onField("codigoPostal", v)}
        />
      </div>

      <div className="grid grid-cols-[6rem_1fr] gap-4">
        <label className="block">
          <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
            {t("vouchers.to.type")}
          </span>

          <select
            value={company.docTipo}
            onChange={(e) =>
              onField("docTipo", e.target.value as "CIF" | "NIF")
            }
            className={`select select-bordered w-full ${SURFACE}`}
          >
            <option value="CIF">CIF</option>
            <option value="NIF">NIF</option>
          </select>
        </label>

        <Campo
          label={t("vouchers.to.number")}
          value={company.docNumero}
          onChange={(v) => onField("docNumero", v)}
        />
      </div>
    </Seccion>
  );
}
