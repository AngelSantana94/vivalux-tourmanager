import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

// ─── MODAL PROPIO (nada de ventanas del navegador) ──────────────────────────
// Se cierra con Escape, clic fuera o la X. Va en un portal por encima de los
// popovers (z-10001 > z-10000).

// Botones del pie de un modal: blanco (secundario) y negro (principal).
export const BTN_WHITE =
  "h-9 px-4 rounded-lg text-sm font-semibold bg-white text-black border border-black/25 hover:bg-neutral-100 disabled:opacity-50";
export const BTN_BLACK =
  "h-9 px-4 rounded-lg text-sm font-semibold bg-black text-white border border-black hover:bg-neutral-800 disabled:opacity-50 inline-flex items-center justify-center gap-2";

export default function ModalShell({
  title,
  subtitle,
  onClose,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-black/45"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        className={`w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[90vh] flex flex-col rounded-2xl bg-base-100 text-base-content border border-base-content/10 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-base-content/10">
          <div className="min-w-0">
            <h3 className="text-base font-bold leading-tight">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-base-content/55 truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 size-7 rounded-lg flex items-center justify-center text-base-content/50 hover:bg-base-200"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
