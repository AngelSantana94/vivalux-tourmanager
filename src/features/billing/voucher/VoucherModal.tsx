import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FilePlus2,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import AddToTourView from "./AddToTourView";
import { useVoucherModal } from "./useVoucherModal";
import type { VoucherView } from "./types";

interface Props {
  voucher: VoucherView;
  /** "history" oculta Añadir al tour y Borrar. */
  mode: "new" | "history";
  onClose: () => void;
  onDelete?: () => Promise<void>;
}

export default function VoucherModal({
  voucher,
  mode,
  onClose,
  onDelete,
}: Props) {
  const { t } = useTranslation("billing");
  const {
    view,
    setView,
    tours,
    noGuide,
    selected,
    setSelected,
    busy,
    deleting,
    msg,
    selectedOpt,
    handleDownload,
    handleShare,
    handleDelete,
    handleAddToTour,
  } = useVoucherModal({ voucher, onDelete });

  return createPortal(
    <div className="fixed inset-0 z-[999] flex md:items-center md:justify-center md:bg-black/40 md:p-6">
      <div className="flex flex-col w-full h-full bg-base-100 md:h-auto md:max-h-[90vh] md:max-w-2xl md:rounded-2xl md:shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-base-content/10 shrink-0">
          {view === "tours" ? (
            <button
              onClick={() => setView("main")}
              className="btn btn-ghost btn-sm gap-1"
            >
              <ArrowLeft size={16} /> Volver
            </button>
          ) : (
            <span className="text-sm font-bold truncate">
              {t("vouchers.generated")} · {voucher.numero}
            </span>
          )}
          <button
            onClick={onClose}
            className="btn btn-ghost btn-sm btn-square ml-auto"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        {view === "main" ? (
          <>
            <div className="flex-1 min-h-0 md:h-[65vh] md:flex-none">
              <iframe
                src={voucher.pdfUrl}
                title={t("vouchers.generated")}
                className="w-full h-full"
              />
            </div>
            {msg && (
              <p
                className={`px-4 pt-3 text-sm ${
                  msg.ok ? "text-emerald-600" : "text-red-500"
                }`}
              >
                {msg.text}
              </p>
            )}
            <div className="flex flex-wrap gap-2 p-4 border-t border-base-content/10 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {mode === "new" && (
                <button
                  onClick={() => setView("tours")}
                  className="btn btn-sm gap-2 bg-base-content text-base-100 border-none"
                >
                  <FilePlus2 size={14} />
                  {t("vouchers.actions.addToTour", "Añadir al tour")}
                </button>
              )}
              <button
                onClick={handleShare}
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
              >
                <Share2 size={14} /> {t("vouchers.actions.share")}
              </button>
              <button
                onClick={handleDownload}
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
              >
                <Download size={14} /> {t("vouchers.actions.download")}
              </button>
              <a
                href={voucher.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none md:hidden"
              >
                <ExternalLink size={14} /> Abrir
              </a>
              {mode === "new" && onDelete && (
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="btn btn-sm gap-2 btn-ghost text-red-500 ml-auto disabled:opacity-40"
                >
                  {deleting ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  {t("vouchers.actions.delete")}
                </button>
              )}
            </div>
          </>
        ) : (
          <AddToTourView
            noGuide={noGuide}
            tours={tours}
            selected={selected}
            selectedOpt={selectedOpt}
            msg={msg}
            busy={busy}
            onSelect={setSelected}
            onConfirm={handleAddToTour}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}
