import { Download, Share2, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AdminVoucherResult } from "../../services/adminVoucher.adapter";
import { SURFACE } from "../constants";
import type { Tab } from "../types";

interface Props {
  resultado: AdminVoucherResult;
  tab: Tab;
  error: string | null;
  borrando: boolean;
  onCompartir: () => void;
  onDescargar: () => void;
  onBorrar: () => void;
  onLimpiar: () => void;
}

// Resultado (recién generado o abierto desde el historial): vista previa y acciones.
export default function ResultPanel({
  resultado,
  tab,
  error,
  borrando,
  onCompartir,
  onDescargar,
  onBorrar,
  onLimpiar,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <div
      className={`mt-8 ${SURFACE} border border-base-content/10 rounded-2xl p-5 shadow-sm`}
    >
      <h2 className="mb-3 text-xs font-bold opacity-40 uppercase tracking-widest">
        {t("vouchers.generated")}
      </h2>

      <div className="overflow-hidden rounded-xl border border-base-content/10">
        <iframe
          src={resultado.pdfUrl}
          title={t("vouchers.generated")}
          className="h-[70vh] w-full"
        />
      </div>

      {tab === "history" && error && (
        <p className="mt-3 text-sm text-red-500">{error}</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={onCompartir}
          className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
        >
          <Share2 size={14} />
          {t("vouchers.actions.share")}
        </button>

        <button
          onClick={onDescargar}
          className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
        >
          <Download size={14} />
          {t("vouchers.actions.download")}
        </button>

        <button
          onClick={onBorrar}
          disabled={borrando}
          className={`btn btn-sm gap-2 ${SURFACE} text-red-500 hover:bg-red-50 border-none disabled:opacity-40`}
        >
          {borrando ? (
            <span className="loading loading-spinner loading-xs" />
          ) : (
            <Trash2 size={14} />
          )}

          {t("vouchers.actions.delete")}
        </button>

        <button onClick={onLimpiar} className="btn btn-sm btn-ghost ml-auto">
          {t("vouchers.actions.clearWindow")}
        </button>
      </div>
    </div>
  );
}
