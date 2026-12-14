import { useContext } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { GuideDragHandleContext } from "./GuideDragHandle";

const ORANGE_GRADIENT = "linear-gradient(135deg, #ff6b35, #f59e0b)";

// Walkie talkie: antena, cuerpo, altavoz y botón. Mismo trazo que lucide.
function WalkieTalkieIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 6V2" />
      <rect x="5" y="6" width="14" height="16" rx="3" />
      <path d="M9 11h6" />
      <path d="M9 14h6" />
      <circle cx="12" cy="18" r="1" />
    </svg>
  );
}

interface GuideButtonProps {
  id: string;
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
  hasAccount: boolean; // true si guides.user_id no es null
  isAdmin?: boolean; // profiles.role === "admin"
  radioQuantity?: number; // guides.radio_quantity (0 = sin radios)
  onClick?: (id: string) => void;
}

function getInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase();
}

export default function GuideButton({
  id,
  name,
  email,
  avatarUrl,
  hasAccount,
  isAdmin = false,
  radioQuantity = 0,
  onClick,
}: GuideButtonProps) {
  // En móvil (dentro de DraggableGuide) el avatar es el asa de arrastre.
  // En escritorio y en el DragOverlay vale null y el avatar es solo decoración.
  const handle = useContext(GuideDragHandleContext);

  return (
    <button
      type="button"
      onClick={() => onClick?.(id)}
      className="group w-full text-left bg-base-100 border border-base-content/10 rounded-2xl p-5 flex items-center gap-4 hover:shadow-sm hover:border-primary/20 transition-all cursor-pointer [html[data-theme='light']_&]:bg-white"
    >
      {/* Avatar + insignias */}
      <div className="relative shrink-0">
        <div
          ref={handle?.setActivatorNodeRef}
          {...(handle?.listeners ?? {})}
          className={[
            "w-12 h-12 rounded-full overflow-hidden flex items-center justify-center bg-primary text-primary-content font-bold text-base",
            // touch-none solo en el asa: el resto de la tarjeta hace scroll.
            handle ? "touch-none cursor-grab active:cursor-grabbing" : "",
          ].join(" ")}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={name}
              draggable={false}
              className="w-full h-full object-cover pointer-events-none"
            />
          ) : (
            getInitial(name)
          )}
        </div>

        {isAdmin && (
          <span
            title="Administrador"
            className="pointer-events-none absolute -bottom-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white shadow ring-2 ring-base-100 [html[data-theme='light']_&]:ring-white"
          >
            <ShieldCheck size={11} />
          </span>
        )}

        {radioQuantity > 0 && (
          <span
            title={`${radioQuantity} ${radioQuantity === 1 ? "radio" : "radios"}`}
            className="pointer-events-none absolute -bottom-1 -right-2 flex h-5 items-center gap-0.5 rounded-full pl-1 pr-1.5 text-white shadow ring-2 ring-base-100 [html[data-theme='light']_&]:ring-white"
            style={{ background: ORANGE_GRADIENT }}
          >
            <WalkieTalkieIcon size={11} />
            <span className="text-[10px] font-black leading-none tabular-nums">
              {radioQuantity}
            </span>
          </span>
        )}
      </div>

      {/* Información */}
      <div className="flex flex-col min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold text-base-content truncate">
            {name}
          </span>
          <span
            className={[
              "text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full shrink-0",
              hasAccount
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-700",
            ].join(" ")}
          >
            {hasAccount ? "Registrado" : "Sin registrar"}
          </span>
        </div>

        {email && (
          <span className="text-xs opacity-40 truncate mt-0.5">{email}</span>
        )}
      </div>

      {/* Flecha */}
      <ArrowRight
        size={17}
        className="shrink-0 opacity-20 group-hover:opacity-70 group-hover:translate-x-0.5 transition-all"
      />
    </button>
  );
}
