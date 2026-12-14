import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, X, XCircle } from "lucide-react";
import type { ToastData } from "./types";

// ─── AVISO TIPO TOAST ───────────────────────────────────────────────────────
// Aparece abajo, se cierra solo a los 3,5 s o con la X.
export default function ActionToast({
  toast,
  onClose,
}: {
  toast: ToastData | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, 3500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const Icon = toast.kind === "success" ? CheckCircle2 : XCircle;
  const tone =
    toast.kind === "success"
      ? "text-emerald-500"
      : toast.kind === "reject"
        ? "text-slate-500"
        : "text-red-500";

  return createPortal(
    <div className="fixed inset-x-0 bottom-24 md:bottom-8 z-[80] flex justify-center px-4 pointer-events-none">
      <div
        role="status"
        className="pointer-events-auto flex items-center gap-3 max-w-sm w-full rounded-2xl bg-white text-slate-800 shadow-2xl ring-1 ring-black/5 pl-4 pr-2 py-3 animate-[toastIn_.22s_ease-out]"
      >
        <Icon size={22} className={`shrink-0 ${tone}`} />
        <span className="text-sm font-semibold flex-1">{toast.text}</span>
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="cursor-pointer disabled:cursor-not-allowed w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 active:scale-95 transition"
        >
          <X size={16} />
        </button>
      </div>
      <style>{`@keyframes toastIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
    </div>,
    document.body,
  );
}
