import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";

// Contenedor de modal: pantalla completa en móvil, centrado en portátil.
// Se cierra con la X o con Escape (no con clic fuera, para no perder lo escrito).
export default function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("login");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 md:flex md:items-center md:justify-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative bg-white w-full h-full overflow-y-auto md:h-auto md:max-h-[90vh] md:max-w-lg md:rounded-3xl md:shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("modal.close")}
          className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
        >
          <X size={16} />
        </button>

        <div className="p-5 sm:p-6 pt-14 md:pt-6">{children}</div>
      </div>
    </div>
  );
}
