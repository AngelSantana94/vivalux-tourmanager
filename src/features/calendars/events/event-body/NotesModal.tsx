import { useEffect } from "react";
import { createPortal } from "react-dom";
import { StickyNote, X } from "lucide-react";
import { renderNotesText } from "./renderNotesText";

export default function NotesModal({
  title,
  text,
  onClose,
}: {
  title: string;
  text: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Por encima de EventPage (z-[999] en móvil).
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-stretch justify-center md:items-center md:p-6">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex h-full w-full flex-col bg-base-100 [html[data-theme='light']_&]:bg-white md:h-auto md:max-h-[85vh] md:max-w-2xl md:rounded-3xl md:shadow-2xl"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-base-content/10 px-4 py-3.5 md:px-6 md:py-4">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-orange-100 text-orange-600">
            <StickyNote size={16} />
          </div>
          <h2 className="flex-1 min-w-0 truncate text-base font-black tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="btn btn-ghost btn-circle btn-sm"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-6 md:pb-6">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
            {renderNotesText(text)}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
