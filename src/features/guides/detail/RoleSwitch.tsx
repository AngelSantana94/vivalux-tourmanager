import { Loader2 } from "lucide-react";
import type { ProfileRole } from "./types";

// ─── SELECTOR GUÍA / ADMIN ──────────────────────────────────────────────────
export default function RoleSwitch({
  role,
  canEdit,
  saving,
  onChange,
}: {
  role: ProfileRole;
  canEdit: boolean;
  saving: boolean;
  onChange: (next: ProfileRole) => void;
}) {
  if (!canEdit) {
    return (
      <span
        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-widest ${
          role === "admin"
            ? "bg-primary/10 text-primary"
            : "bg-base-200 text-base-content/50"
        }`}
      >
        {role === "admin" ? "Admin" : "Guía"}
      </span>
    );
  }

  const base =
    "rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-60";

  return (
    <div className="inline-flex items-center gap-2">
      <div className="inline-flex rounded-full bg-base-200 p-1">
        <button
          type="button"
          disabled={saving}
          onClick={() => onChange("guide")}
          aria-pressed={role === "guide"}
          className={`${base} ${
            role === "guide"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-base-content/50 hover:text-base-content"
          }`}
        >
          Guía
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => onChange("admin")}
          aria-pressed={role === "admin"}
          className={`${base} ${
            role === "admin"
              ? "bg-primary text-primary-content shadow-sm"
              : "text-base-content/50 hover:text-base-content"
          }`}
        >
          Admin
        </button>
      </div>
      {saving && (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-base-content/40" />
      )}
    </div>
  );
}
