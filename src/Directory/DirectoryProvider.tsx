import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Mail,
  Pencil,
  Plus,
  Compass,
} from "lucide-react";
import { type DirectoryItem } from "./Services/Directory.adapter";
import { providerCardStyle, providerColor } from "../Calendars/ProviderColors";
import DirectoryOperator from "./DirectoryOperator";
import DirectoryTourLeader from "./DirectoryTourleader";
import { findSimilarIds } from "./DirectoryUtils";

export interface ProviderData {
  id: string | null;
  name: string;
  /** providers.color (#RRGGBB). Si falta, se usa el color por defecto del proveedor. */
  color?: string | null;
  /** providers.color_bruselas: segundo color (solo Bespoke). */
  colorBruselas?: string | null;
  /** Degradado (2-3 colores) de Brujas, o null si es sólido. */
  gradient?: string[] | null;
  /** Degradado de Bruselas (solo proveedores con dos colores). */
  gradientBruselas?: string[] | null;
  operators: DirectoryItem[];
  leaders: DirectoryItem[];
}

// ─── TARJETA (cuadrícula de proveedores) ────────────────────────────────────
// Lleva el color del proveedor (el mismo que ven en el calendario). El lápiz
// (arriba a la derecha) llama a `onEdit`; el modal vive en DirectoryView.
export function ProviderCard({
  provider,
  dismissed,
  onOpen,
  onEdit,
}: {
  provider: ProviderData;
  dismissed: Set<string>;
  onOpen: () => void;
  onEdit?: () => void;
}) {
  const unassigned = provider.id === null;
  const hasDuplicates =
    findSimilarIds(provider.operators, dismissed).size +
      findSimilarIds(provider.leaders, dismissed).size >
    0;
  const color = providerColor(provider.id, provider.color);
  const canEdit = !!provider.id && !!onEdit;

  return (
    <div
      className={`relative rounded-2xl min-h-[136px] transition ${
        unassigned
          ? "bg-base-100 border border-dashed border-base-content/20"
          : "text-white shadow-md hover:shadow-xl hover:brightness-110"
      }`}
      style={
        unassigned
          ? undefined
          : providerCardStyle(provider.name, color, null, provider.gradient)
      }
    >
      <button
        onClick={onOpen}
        className={`cursor-pointer w-full h-full min-h-[136px] text-left p-5 rounded-2xl flex flex-col justify-between gap-4 ${
          canEdit ? "pr-16" : ""
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
              unassigned
                ? "bg-slate-100 text-slate-500"
                : "bg-white/20 ring-1 ring-white/40 text-white"
            }`}
          >
            <Compass size={22} />
          </div>
          <span className="text-lg font-bold truncate flex-1">
            {provider.name}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className={`text-sm ${unassigned ? "opacity-60" : "opacity-90"}`}>
            {provider.operators.length} operadores · {provider.leaders.length}{" "}
            guías correo
          </p>
          {hasDuplicates && (
            <span className="badge badge-warning gap-1 shrink-0">
              <AlertTriangle size={12} />
              Revisar
            </span>
          )}
        </div>
      </button>

      {canEdit && (
        <button
          onClick={onEdit}
          aria-label={`Editar ${provider.name}`}
          title="Editar nombre y color"
          className="cursor-pointer absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center bg-white/20 hover:bg-white/35 ring-1 ring-white/40 text-white active:scale-95 transition"
        >
          <Pencil size={16} />
        </button>
      )}
    </div>
  );
}

// ─── TARJETA "AÑADIR PROVEEDOR" ─────────────────────────────────────────────
// Misma medida que las demás, en blanco y con un aura azul → rosa alrededor.
export function AddProviderCard({ onClick }: { onClick: () => void }) {
  return (
    <div className="relative group min-h-[136px]">
      {/* Aura */}
      <div
        aria-hidden
        className="absolute -inset-[3px] rounded-[1.25rem] opacity-70 blur-[10px] transition-all duration-300 group-hover:opacity-100 group-hover:-inset-[5px]"
        style={{
          background:
            "linear-gradient(100deg,#7DD3FC 0%,#93C5FD 28%,#C4B5FD 58%,#F0ABFC 82%,#F9A8D4 100%)",
        }}
      />
      <button
        onClick={onClick}
        className="cursor-pointer relative w-full h-full min-h-[136px] rounded-2xl bg-white text-slate-800 shadow-sm ring-1 ring-black/5 p-5 flex flex-col justify-between gap-4 text-left active:scale-[0.99] transition"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-slate-100 text-slate-600">
            <Plus size={22} strokeWidth={2.4} />
          </div>
          <span className="text-lg font-bold flex-1">Añadir proveedor</span>
        </div>
        <p className="text-sm text-slate-500">
          Crea uno nuevo y elige su color
        </p>
      </button>
    </div>
  );
}

// ─── DETALLE DE UN PROVEEDOR ────────────────────────────────────────────────
type Tab = "operator" | "leader";

export default function DirectoryProvider({
  provider,
  dismissed,
  onBack,
  onChanged,
  onEdit,
}: {
  provider: ProviderData;
  dismissed: Set<string>;
  onBack: () => void;
  onChanged: () => Promise<void>;
  /** Abre el modal de nombre + color (lo gestiona DirectoryView). */
  onEdit?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("operator");
  const color = providerColor(provider.id, provider.color);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6">
      <button
        onClick={onBack}
        className="btn btn-ghost btn-sm gap-1.5 -ml-2 mb-2"
      >
        <ArrowLeft size={15} />
        Proveedores
      </button>

      <div className="flex items-center gap-2.5 mb-4">
        <span
          className="w-4 h-4 rounded-full shrink-0 ring-1 ring-black/10"
          style={{ backgroundColor: color }}
        />
        <h1 className="text-xl font-bold truncate">{provider.name}</h1>
        {provider.id && onEdit && (
          <button
            className="cursor-pointer btn btn-ghost btn-xs btn-square"
            onClick={onEdit}
            aria-label="Editar proveedor"
            title="Editar nombre y color"
          >
            <Pencil size={14} />
          </button>
        )}
      </div>

      <div role="tablist" className="tabs tabs-boxed mb-4 w-fit">
        <button
          role="tab"
          className={`tab gap-1.5 ${tab === "operator" ? "tab-active" : ""}`}
          onClick={() => setTab("operator")}
        >
          <Building2 size={14} />
          Operadores ({provider.operators.length})
        </button>
        <button
          role="tab"
          className={`tab gap-1.5 ${tab === "leader" ? "tab-active" : ""}`}
          onClick={() => setTab("leader")}
        >
          <Mail size={14} />
          Guías correo ({provider.leaders.length})
        </button>
      </div>

      {tab === "operator" ? (
        <DirectoryOperator
          items={provider.operators}
          providerId={provider.id}
          dismissed={dismissed}
          onChanged={onChanged}
        />
      ) : (
        <DirectoryTourLeader
          items={provider.leaders}
          providerId={provider.id}
          providerOperators={provider.operators}
          dismissed={dismissed}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}
