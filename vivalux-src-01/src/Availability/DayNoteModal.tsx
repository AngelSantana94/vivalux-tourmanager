import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Trash2 } from "lucide-react";

const SURFACE = "bg-base-100 [html[data-theme='light']_&]:bg-white";
const MAX_LENGTH = 500;

interface DayNoteModalProps {
  dateISO: string;
  initialText: string;
  onSave: (text: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

function isoToDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export default function DayNoteModal({
  dateISO,
  initialText,
  onSave,
  onDelete,
  onClose,
}: DayNoteModalProps) {
  const { t, i18n } = useTranslation("availability");
  const lang = i18n.language.slice(0, 2);

  const [visible, setVisible] = useState(false);
  const [text, setText] = useState(initialText);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // "martes, 20 de octubre" / "Tuesday, October 20" / "dinsdag 20 oktober"
  const title = useMemo(() => {
    const label = new Intl.DateTimeFormat(lang, {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(isoToDate(dateISO));
    return `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
  }, [lang, dateISO]);

  // Cierra con la misma animación de salida que el modal del calendario.
  function finish(action: () => void) {
    setVisible(false);
    setTimeout(action, 220);
  }

  const canSave = text.trim() !== "" || initialText !== "";

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-0 md:p-4">
      <div
        className={[
          "absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200",
          visible ? "opacity-100" : "opacity-0",
        ].join(" ")}
        onClick={() => finish(onClose)}
      />

      <div
        className={[
          "relative flex h-full w-full flex-col shadow-2xl",
          "md:h-auto md:max-w-lg md:rounded-3xl",
          "transform transition-all duration-300 ease-out",
          SURFACE,
          visible ? "opacity-100 scale-100" : "opacity-0 scale-95",
        ].join(" ")}
      >
        {/* Cabecera: el día, grande, para que el guía sepa dónde está */}
        <div className="flex items-center gap-3 border-b border-base-content/10 px-5 py-4 shrink-0">
          <button
            type="button"
            onClick={() => finish(onClose)}
            className="btn btn-ghost btn-circle"
            aria-label={t("noteModal.close")}
          >
            <ArrowLeft size={24} />
          </button>

          <h2 className="text-2xl font-black leading-tight tracking-tight">
            {title}
          </h2>
        </div>

        <div className="flex flex-1 min-h-0 flex-col gap-4 px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <label className="flex flex-1 min-h-0 flex-col gap-2 md:flex-none">
            <span className="text-sm font-bold uppercase tracking-wider opacity-60">
              {t("noteModal.label")}
            </span>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_LENGTH}
              autoFocus
              placeholder={t("noteModal.placeholder")}
              className={`textarea textarea-bordered w-full flex-1 resize-none text-xl leading-relaxed md:h-48 md:flex-none md:text-lg ${SURFACE}`}
            />
          </label>

          <div className="flex flex-col gap-2 shrink-0">
            <button
              type="button"
              disabled={!canSave}
              onClick={() => finish(() => onSave(text))}
              className="btn h-14 min-h-0 w-full border-none bg-base-content text-lg font-bold text-base-100 hover:bg-base-content/85 disabled:opacity-30"
            >
              {t("noteModal.save")}
            </button>

            {initialText !== "" && (
              <button
                type="button"
                onClick={() => finish(onDelete)}
                className="btn btn-ghost h-12 min-h-0 w-full gap-2 text-base text-error"
              >
                <Trash2 size={18} />
                {t("noteModal.delete")}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}