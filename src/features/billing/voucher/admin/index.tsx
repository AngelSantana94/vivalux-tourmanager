import { useTranslation } from "react-i18next";
import { SURFACE } from "../constants";
import AdminHistory from "./AdminHistory";
import CompanySection from "./CompanySection";
import ExpSection from "./ExpSection";
import GuidesSection from "./GuidesSection";
import IssuerSection from "./IssuerSection";
import ItemsSection from "./ItemsSection";
import ResultPanel from "./ResultPanel";
import { useVoucherAdmin } from "./useVoucherAdmin";

export default function VoucherAdmin() {
  const { t } = useTranslation("billing");
  const v = useVoucherAdmin();
  const { expSel } = v;

  if (!v.isAdmin) {
    return (
      <div className="p-6 text-sm opacity-70">
        {t("vouchers.messages.adminOnly")}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight">
          {t("vouchers.adminTitle")}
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
              ["voucher", t("vouchers.tabs.voucher")],
              ["history", t("vouchers.tabs.history")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={v.tab === key}
              onClick={() => v.setTab(key)}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                v.tab === key
                  ? "bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm"
                  : "opacity-50 hover:opacity-80"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {v.tab === "voucher" ? (
          <>
            <div
              className={`${SURFACE} border border-base-content/10 rounded-2xl p-5 space-y-6 shadow-sm`}
            >
              <ExpSection
                exp={expSel.exp}
                expModo={expSel.expModo}
                expFecha={expSel.expFecha}
                tourSel={expSel.tourSel}
                toursDia={expSel.toursDia}
                cargandoTours={expSel.cargandoTours}
                errorTours={expSel.errorTours}
                onChangeModo={expSel.cambiarExpModo}
                onChangeExp={expSel.setExp}
                onChangeFecha={expSel.cambiarExpFecha}
                onChooseTour={expSel.elegirTour}
              />

              <CompanySection
                company={v.company}
                modoNuevo={v.empresaModoNuevo}
                empresasConocidas={v.empresasConocidas}
                onField={v.setCompanyField}
                onVolverALista={() => v.setEmpresaModoNuevo(false)}
                onSeleccionarEmpresa={v.handleSeleccionarEmpresa}
              />

              <ItemsSection
                items={v.items}
                total={v.total}
                onUpdate={v.updateItem}
                onRemove={v.removeItem}
                onAdd={v.addItem}
              />

              <GuidesSection
                guides={v.guides}
                onUpdate={v.updateGuide}
                onRemove={v.removeGuide}
                onAdd={v.addGuide}
              />

              <IssuerSection
                emisor={v.emisor}
                guardado={v.emisorGuardado}
                editando={v.editandoEmisor}
                onChange={v.updateEmisor}
                onEdit={() => v.setEditandoEmisor(true)}
              />
            </div>

            {v.error && <p className="mt-4 text-sm text-red-500">{v.error}</p>}

            <button
              onClick={v.handleGenerar}
              disabled={!v.camposCompletos || v.generando}
              className="btn mt-6 w-full bg-base-content text-base-100 hover:bg-base-content/85 border-none font-semibold disabled:opacity-30"
            >
              {v.generando ? (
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
          <AdminHistory
            refreshKey={v.historyKey}
            onOpen={v.openFromHistory}
            onDeleted={v.closeIfOpen}
          />
        )}

        {/* Resultado (recién generado o abierto desde el historial) */}
        {v.resultado && (
          <ResultPanel
            resultado={v.resultado}
            tab={v.tab}
            error={v.error}
            borrando={v.borrando}
            onCompartir={v.handleCompartir}
            onDescargar={v.handleDescargar}
            onBorrar={v.handleBorrar}
            onLimpiar={v.handleLimpiarVentana}
          />
        )}
      </div>
    </div>
  );
}
