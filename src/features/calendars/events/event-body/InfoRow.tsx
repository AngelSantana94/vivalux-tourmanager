import type { ReactNode } from "react";

// ─── FILA DATO (icono coloreado + label + valor/edición) ───────────────────
// `wrap`: el valor puede ocupar varias líneas (notas largas) en vez de
// cortarse con "…".
export default function InfoRow({
  icon,
  iconBg,
  iconColor,
  label,
  value,
  editing,
  editField,
  extra,
  stackOnMobile = false,
  wrap = false,
}: {
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
  label: string;
  value: string | null;
  editing?: boolean;
  editField?: ReactNode;
  extra?: ReactNode;
  stackOnMobile?: boolean;
  wrap?: boolean;
}) {
  const valueClass = wrap
    ? "text-sm font-medium block whitespace-pre-wrap break-words"
    : "text-sm font-medium truncate";

  return (
    <div
      className={`flex ${
        wrap ? "items-start" : "items-start sm:items-center"
      } gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 border-b border-base-content/8 last:border-none`}
    >
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg} ${iconColor}`}
      >
        {icon}
      </div>

      {stackOnMobile ? (
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-2 min-w-0 sm:flex-1">
            <span className="text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0">
              {label}
            </span>
            <div className="min-w-0 flex-1">
              {editing && editField ? (
                editField
              ) : (
                <span className="text-sm font-semibold truncate block">
                  {value || "—"}
                </span>
              )}
            </div>
          </div>
          {!editing && extra && (
            <div className="pl-24 sm:pl-0 shrink-0">{extra}</div>
          )}
        </div>
      ) : (
        <>
          <span
            className={`text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0 ${
              wrap ? "pt-2.5" : ""
            }`}
          >
            {label}
          </span>
          <div
            className={`flex-1 min-w-0 flex gap-2 ${
              wrap ? "items-start pt-2" : "items-center"
            }`}
          >
            {editing && editField ? (
              editField
            ) : (
              <span className={valueClass}>{value || "—"}</span>
            )}
            {!editing && extra}
          </div>
        </>
      )}
    </div>
  );
}
