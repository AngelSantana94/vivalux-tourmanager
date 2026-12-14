import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import VoucherModal from "./VoucherModal";
import VoucherHistory from "./VoucherHistory";
import Campo from "./Campo";
import VoucherComboBox from "./VoucherComboBox";
import { SURFACE } from "./constants";
import { useVoucherForm } from "./useVoucherForm";

export default function Voucher() {
  const { t } = useTranslation("billing");
  const {
    tab,
    setTab,
    form,
    generando,
    resultado,
    setResultado,
    error,
    empresasConocidas,
    guiasConocidas,
    empresaModoNuevo,
    setEmpresaModoNuevo,
    guiaTourModoNuevo,
    setGuiaTourModoNuevo,
    radiosOn,
    setRadiosOn,
    radiosCantidad,
    setRadiosCantidad,
    radiosPrecio,
    setRadiosPrecio,
    camposCompletos,
    handleChange,
    handleSeleccionarEmpresa,
    handleSeleccionarGuiaTour,
    handleGenerar,
    handleBorrar,
  } = useVoucherForm();

  return (
    <div className="flex flex-col gap-6 pb-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight">
          {t("vouchers.title")}
        </h1>
      </div>

      <div className="mx-auto w-full max-w-xl">
        {/* ── Pestañas ── */}
        <div
          role="tablist"
          className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-base-200 p-1"
        >
          {(
            [
              ["voucher", t("vouchers.tabs.voucher", "Voucher")],
              ["history", t("vouchers.tabs.history", "Historial")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                tab === key
                  ? "bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm"
                  : "opacity-50 hover:opacity-80"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "voucher" ? (
          <>
            <div
              className={`${SURFACE} border border-base-content/10 rounded-2xl p-5 space-y-4 shadow-sm`}
            >
              <VoucherComboBox
                autoFocus
                label={t("vouchers.form.companyOrRecipient")}
                valorLibre={form.empresa}
                onChangeLibre={(v) => handleChange("empresa", v)}
                modoNuevo={empresaModoNuevo}
                onVolverALista={() => setEmpresaModoNuevo(false)}
                opciones={Object.keys(empresasConocidas)}
                onSeleccionar={handleSeleccionarEmpresa}
              />

              <Campo
                label={t("vouchers.form.nif")}
                value={form.nif}
                onChange={(v) => handleChange("nif", v)}
              />

              <Campo
                label={t("vouchers.form.address")}
                value={form.direccion}
                onChange={(v) => handleChange("direccion", v)}
              />

              <Campo
                label={t("vouchers.form.postalCodeCity")}
                value={form.cpCiudad}
                onChange={(v) => handleChange("cpCiudad", v)}
              />

              <VoucherComboBox
                autoFocus
                label={t("vouchers.form.tourGuide")}
                valorLibre={form.guiaTour}
                onChangeLibre={(v) => handleChange("guiaTour", v)}
                modoNuevo={guiaTourModoNuevo}
                onVolverALista={() => setGuiaTourModoNuevo(false)}
                opciones={guiasConocidas}
                onSeleccionar={handleSeleccionarGuiaTour}
              />

              <Campo
                label={t("vouchers.form.concept")}
                value={form.concepto}
                onChange={(v) => handleChange("concepto", v)}
                placeholder={t("vouchers.form.exampleConcept")}
              />

              <div className="grid grid-cols-2 gap-4">
                <Campo
                  label={t("vouchers.form.amount")}
                  value={form.importe}
                  onChange={(v) => handleChange("importe", v)}
                  type="number"
                />

                <Campo
                  label={t("vouchers.form.pax")}
                  value={form.pax}
                  onChange={(v) => handleChange("pax", v)}
                  type="number"
                />
              </div>

              {!radiosOn ? (
                <button
                  type="button"
                  onClick={() => setRadiosOn(true)}
                  className="btn btn-sm btn-ghost gap-1.5 self-start"
                >
                  <Plus size={14} />
                  Agregar radios
                </button>
              ) : (
                <div className="grid grid-cols-[1fr_1fr_2rem] gap-2 items-end">
                  <Campo
                    label="Cantidad de radios"
                    value={radiosCantidad}
                    onChange={setRadiosCantidad}
                    type="number"
                  />
                  <Campo
                    label="Precio por unidad"
                    value={radiosPrecio}
                    onChange={setRadiosPrecio}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setRadiosOn(false);
                      setRadiosCantidad("");
                      setRadiosPrecio("2.5");
                    }}
                    className="btn btn-ghost btn-sm btn-square mb-1"
                    aria-label="Quitar radios"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <Campo
                label={t("vouchers.form.guideInCharge")}
                value={form.guiaEncargado}
                onChange={(v) => handleChange("guiaEncargado", v)}
              />
            </div>

            {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

            <button
              onClick={handleGenerar}
              disabled={!camposCompletos || generando}
              className="btn mt-6 w-full bg-base-content text-base-100 hover:bg-base-content/85 border-none font-semibold disabled:opacity-30"
            >
              {generando ? (
                <>
                  <span className="loading loading-spinner loading-sm" />
                  {t("vouchers.actions.generating")}
                </>
              ) : (
                t("vouchers.actions.generate")
              )}
            </button>
          </>
        ) : (
          <VoucherHistory refreshKey={resultado?.id} />
        )}

        {resultado && (
          <VoucherModal
            voucher={resultado}
            mode="new"
            onClose={() => setResultado(null)}
            onDelete={handleBorrar}
          />
        )}
      </div>
    </div>
  );
}
