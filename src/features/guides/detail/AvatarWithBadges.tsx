import { ShieldCheck } from "lucide-react";
import Avatar from "../../../shared/ui/Avatar";
import WalkieTalkieIcon from "../../../shared/ui/WalkieTalkieIcon";
import { ORANGE_GRADIENT } from "./constants";

// ─── FOTO / INICIAL CON INSIGNIAS ───────────────────────────────────────────
// Izquierda: escudo si es admin. Derecha: radios con su cantidad.
export default function AvatarWithBadges({
  name,
  photoUrl,
  isAdminRole,
  radios,
}: {
  name: string;
  photoUrl: string | null;
  isAdminRole: boolean;
  radios: number;
}) {
  return (
    <div className="relative shrink-0">
      <Avatar profile={{ name, photoUrl }} size={104} />

      {isAdminRole && (
        <span
          title="Administrador"
          className="absolute -bottom-1 -left-1 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg ring-[3px] ring-base-100"
        >
          <ShieldCheck size={16} />
        </span>
      )}

      {radios > 0 && (
        <span
          title={`${radios} ${radios === 1 ? "radio" : "radios"}`}
          className="absolute -bottom-1 -right-1 flex h-8 items-center gap-1 rounded-full pl-2 pr-2.5 text-white shadow-lg ring-[3px] ring-base-100"
          style={{ background: ORANGE_GRADIENT }}
        >
          <WalkieTalkieIcon size={14} />
          <span className="text-xs font-black tabular-nums">{radios}</span>
        </span>
      )}
    </div>
  );
}
