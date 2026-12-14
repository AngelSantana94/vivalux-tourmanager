import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X, XCircle } from "lucide-react";
import type { CalendarEvent } from "../../../../shared/domain/tours";

// ─── MODAL DE CONFIRMACIÓN (rechazar) ───────────────────────────────────────
// Propio de la app, no el confirm() del navegador. Pantalla completa en móvil,
// centrado en escritorio.
export default function RejectModal({
  event,
  busy,
  onCancel,
  onConfirm,
}: {
  event: CalendarEvent | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation("boardDay");

  useEffect(() => {
    if (!event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [event, busy, onCancel]);

  if (!event) return null;

  const operator = (event.meta?.operatorName as string | null) ?? null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex md:items-center md:justify-center md:p-6 bg-black/50 backdrop-blur-[2px]"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-col w-full h-full md:h-auto md:max-w-sm bg-base-100 [html[data-theme='light']_&]:bg-white md:rounded-3xl shadow-2xl px-6 pt-6 pb-8 md:pb-6"
      >
        <button
          onClick={onCancel}
          disabled={busy}
          aria-label="Cerrar"
          className="cursor-pointer disabled:cursor-not-allowed absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-base-content/10 transition"
        >
          <X size={20} />
        </button>

        <div className="flex-1 md:flex-none flex flex-col items-center justify-center text-center gap-3">
          <span className="w-14 h-14 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center">
            <XCircle size={30} />
          </span>
          <h3 className="text-lg font-extrabold">
            {t("rejectModal.title", { defaultValue: "¿Rechazar este tour?" })}
          </h3>
          <p className="text-sm opacity-70 max-w-[18rem]">
            {t("rejectModal.body", {
              defaultValue:
                "Dejarás de estar asignado y la coordinadora será avisada.",
            })}
          </p>
          <div className="mt-1 rounded-xl bg-base-content/5 px-4 py-2.5 text-sm">
            <div className="font-bold">{operator ?? event.tour}</div>
            <div className="text-xs opacity-60">
              {event.date} · {event.time}
              {operator ? ` · ${event.tour}` : ""}
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse md:flex-row gap-2 mt-6">
          <button
            onClick={onCancel}
            disabled={busy}
            className="cursor-pointer disabled:cursor-not-allowed btn btn-ghost md:flex-1 rounded-xl h-12 md:h-10 min-h-0 border border-base-content/15"
          >
            {t("rejectModal.back", { defaultValue: "Volver" })}
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="cursor-pointer disabled:cursor-not-allowed btn btn-error md:flex-1 rounded-xl h-12 md:h-10 min-h-0"
          >
            {busy ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              t("rejectModal.confirm", { defaultValue: "Sí, rechazar" })
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
