import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  FileSpreadsheet,
  PenLine,
  Camera,
  FileText,
  MessageCircle,
} from "lucide-react";

import UploadTourDocumentModal from "./UploadTourDocumentModal";
import AddTourManualModal from "./AddTourManualModal";
import AddTourPhotoModal from "./AddTourPhotoModal";
import AddTourPdfModal from "./AddTourPdfModal";
import AddTourWhatsappModal from "./AddTourWhatsappModal";

// ── TIPOS EXPORTADOS (compatibilidad con BoardDay y otros) ──

export interface AddTourOption {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}

export interface AddTourMenuProps {
  className?: string;
  options?: AddTourOption[];
  // Opcional: se llama tras importar tours desde WhatsApp, para que la pantalla
  // recargue la lista (pásale la función que vuelve a ejecutar fetchTours()).
  onToursChanged?: () => void | Promise<void>;
}

// Posición de cada tarjeta respecto al CENTRO del botón (px).
// Forman un arco (cuarto de elipse) alrededor del botón, hacia abajo-izquierda.
// Separación vertical ≥ 62px entre tarjetas (alto de tarjeta: 56px).
const ARC_OFFSETS: { x: number; y: number }[] = [
  { x: -200, y: -6 },
  { x: -192, y: 58 },
  { x: -170, y: 122 },
  { x: -125, y: 186 },
  { x: -40, y: 250 },
];

export default function AddTourMenu({
  className,
  options,
  onToursChanged,
}: AddTourMenuProps) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // ─────────────────────────────────────────────────────────────────────
  // POSICIÓN DEL BOTÓN (centro) para anclar el arco
  // ─────────────────────────────────────────────────────────────────────

  const measure = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }, []);

  const toggle = () => {
    if (!open) measure();
    setOpen((v) => !v);
  };

  // ─────────────────────────────────────────────────────────────────────
  // CERRAR: clic fuera, Escape, scroll, resize
  // ─────────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!open) return;

    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapperRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    function close() {
      setOpen(false);
    }

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    // capture: true para detectar también el scroll horizontal del header
    window.addEventListener("scroll", close, true);

    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  // ─────────────────────────────────────────────────────────────────────
  // OPCIONES
  // ─────────────────────────────────────────────────────────────────────

  const defaultOptions: AddTourOption[] = [
    {
      label: "Cargar documento",
      icon: <FileSpreadsheet size={20} />,
      onClick: () => {
        setOpen(false);
        setUploadModalOpen(true);
      },
    },
    {
      label: "Añadir manualmente",
      icon: <PenLine size={20} />,
      onClick: () => {
        setOpen(false);
        setManualModalOpen(true);
      },
    },
    {
      label: "Añadir desde foto",
      icon: <Camera size={20} />,
      onClick: () => {
        setOpen(false);
        setPhotoModalOpen(true);
      },
    },
    {
      label: "Añadir desde PDF",
      icon: <FileText size={20} />,
      onClick: () => {
        setOpen(false);
        setPdfModalOpen(true);
      },
    },
    {
      label: "Añadir desde WhatsApp",
      icon: <MessageCircle size={20} />,
      onClick: () => {
        setOpen(false);
        setWhatsappModalOpen(true);
      },
    },
  ];

  const menuItems = (
    options && options.length > 0 ? options : defaultOptions
  ).slice(0, ARC_OFFSETS.length);

  // ─────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────

  return (
    <>
      <div
        ref={wrapperRef}
        className={["relative shrink-0", className].filter(Boolean).join(" ")}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={open ? "Cerrar añadir tour" : "Añadir tour"}
          className={[
            "btn btn-sm",
            "gap-2 px-4",
            "bg-base-content hover:bg-base-content/85",
            "border-none text-base-100",
            "font-semibold",
            "transition-all duration-200",
            "shadow-sm",
            open ? "scale-[0.98]" : "scale-100",
          ].join(" ")}
        >
          <Plus
            size={17}
            strokeWidth={2.7}
            className={[
              "transition-transform duration-300",
              open ? "rotate-45" : "rotate-0",
            ].join(" ")}
          />
          <span>Añadir tour</span>
        </button>
      </div>

      {/* ================================================================
          MENÚ RADIAL EN PORTAL (escapa del overflow-x-auto del header)
          ================================================================ */}
      {typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="fixed z-[10000] pointer-events-none"
            style={{ left: origin.x, top: origin.y, width: 0, height: 0 }}
          >
            {menuItems.map((item, i) => {
              const { x, y } = ARC_OFFSETS[i];
              return (
                <div
                  key={item.label}
                  className="absolute left-0 top-0"
                  style={{
                    transform: open
                      ? `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1)`
                      : "translate(-50%, -50%) scale(0.4)",
                    opacity: open ? 1 : 0,
                    transition:
                      "transform 320ms cubic-bezier(0.34, 1.4, 0.64, 1), opacity 200ms ease-out",
                    transitionDelay: open ? `${i * 50}ms` : "0ms",
                  }}
                >
                  <ActionButton
                    label={item.label}
                    icon={item.icon}
                    onClick={item.onClick}
                    interactive={open}
                  />
                </div>
              );
            })}
          </div>,
          document.body,
        )}

      {/* ================================================================
          MODALES
          ================================================================ */}

      {uploadModalOpen && (
        <UploadTourDocumentModal onClose={() => setUploadModalOpen(false)} />
      )}

      {manualModalOpen && (
        <AddTourManualModal
          open={manualModalOpen}
          onClose={() => setManualModalOpen(false)}
        />
      )}

      {/* En portal a <body>: si no, quedan atrapados en el contexto de
          apilamiento del contenedor padre y el Navbar (z-50) los tapa. */}
      {photoModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <AddTourPhotoModal onClose={() => setPhotoModalOpen(false)} />,
          document.body,
        )}

      {pdfModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <AddTourPdfModal onClose={() => setPdfModalOpen(false)} />,
          document.body,
        )}

      {whatsappModalOpen && (
        <AddTourWhatsappModal
          isOpen={whatsappModalOpen}
          onClose={() => setWhatsappModalOpen(false)}
          onImported={onToursChanged}
        />
      )}
    </>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// BOTÓN DE ACCIÓN (tarjeta grande)
// ───────────────────────────────────────────────────────────────────────────

interface ActionButtonProps {
  label: string;
  icon: React.ReactNode;
  onClick?: () => void;
  interactive: boolean;
}

function ActionButton({
  label,
  icon,
  onClick,
  interactive,
}: ActionButtonProps) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={!onClick}
      tabIndex={interactive ? 0 : -1}
      className={[
        "group",
        "flex items-center gap-3",
        "h-14 min-w-[210px]",
        "px-4",
        "rounded-2xl",
        "bg-base-100",
        "border border-base-content/10",
        "shadow-xl",
        "text-base-content",
        "hover:bg-base-200",
        "hover:scale-[1.04]",
        "active:scale-[0.98]",
        "transition-all duration-200",
        "whitespace-nowrap",
        interactive ? "pointer-events-auto" : "pointer-events-none",
      ].join(" ")}
    >
      <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-base-200 group-hover:bg-base-300 transition-colors">
        {icon}
      </span>

      <span className="text-sm font-semibold">{label}</span>
    </button>
  );
}
