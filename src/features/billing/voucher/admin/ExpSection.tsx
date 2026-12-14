import { useTranslation } from "react-i18next";
import type { TourOpcion } from "../../services/adminVoucher.adapter";
import { SURFACE } from "../constants";
import Campo from "./Campo";
import Seccion from "./Seccion";

interface Props {
  exp: string;
  expModo: "tour" | "manual";
  expFecha: string;
  tourSel: string;
  toursDia: TourOpcion[];
  cargandoTours: boolean;
  errorTours: string | null;
  onChangeModo: (modo: "tour" | "manual") => void;
  onChangeExp: (valor: string) => void;
  onChangeFecha: (fecha: string) => void;
  onChooseTour: (id: string) => void;
}

// Cabecera EXP: elegir el tour de un día o escribir el EXP a mano.
export default function ExpSection({
  exp,
  expModo,
  expFecha,
  tourSel,
  toursDia,
  cargandoTours,
  errorTours,
  onChangeModo,
  onChangeExp,
  onChangeFecha,
  onChooseTour,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <Seccion titulo={t("vouchers.exp.title")}>
      <div role="tablist" className="tabs tabs-boxed w-fit">
        <button
          type="button"
          role="tab"
          className={`tab ${expModo === "tour" ? "tab-active" : ""}`}
          onClick={() => onChangeModo("tour")}
        >
          {t("vouchers.exp.chooseTour")}
        </button>

        <button
          type="button"
          role="tab"
          className={`tab ${expModo === "manual" ? "tab-active" : ""}`}
          onClick={() => onChangeModo("manual")}
        >
          {t("vouchers.exp.writeManually")}
        </button>
      </div>

      {expModo === "manual" ? (
        <Campo
          label={t("vouchers.exp.title")}
          value={exp}
          onChange={onChangeExp}
        />
      ) : (
        <>
          <Campo
            label={t("vouchers.exp.tourDay")}
            value={expFecha}
            onChange={onChangeFecha}
            type="date"
          />

          {expFecha && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
                {t("vouchers.exp.tour")}
              </span>

              <select
                value={tourSel}
                onChange={(e) => onChooseTour(e.target.value)}
                disabled={cargandoTours || toursDia.length === 0}
                className={`select select-bordered w-full ${SURFACE}`}
              >
                <option value="" disabled>
                  {cargandoTours
                    ? t("vouchers.exp.loadingTours")
                    : toursDia.length === 0
                      ? t("vouchers.exp.noToursThatDay")
                      : t("vouchers.exp.selectTour")}
                </option>

                {/* Operador · Tipo de tour · ID */}
                {toursDia.map((td) => (
                  <option key={td.id} value={td.id} disabled={!td.service_id}>
                    {`${td.operator ?? t("vouchers.exp.noOperator")} · ${
                      td.tour_type ?? t("vouchers.exp.noName")
                    } · ${td.service_id ?? t("vouchers.exp.noId")}${
                      td.status === "Cancelado"
                        ? ` (${t("vouchers.exp.cancelled")})`
                        : ""
                    }`}
                  </option>
                ))}
              </select>
            </label>
          )}

          {errorTours && <p className="text-xs text-red-500">{errorTours}</p>}

          {exp && (
            <p className="text-xs opacity-60">
              {t("vouchers.exp.expLabel")}:{" "}
              <span className="font-bold">{exp}</span>
            </p>
          )}
        </>
      )}
    </Seccion>
  );
}
