// Efectivo = verde, Factura = amarillo (mismos colores que los badges de Billing).
export function CobroToggle({
  invoiced,
  locked,
  disabled,
  onChange,
}: {
  invoiced: boolean;
  locked?: boolean;
  disabled?: boolean;
  onChange: (invoiced: boolean) => void;
}) {
  if (locked) {
    return (
      <span className="badge badge-success h-8 px-3 text-xs font-semibold">
        Efectivo
      </span>
    );
  }

  const base =
    "rounded-lg px-3 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-50";
  const idle = "text-base-content/50 hover:text-base-content";

  return (
    <div
      className="inline-flex shrink-0 gap-1 rounded-xl bg-base-200 p-1"
      role="group"
      aria-label="Tipo de cobro"
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={!invoiced}
        onClick={() => onChange(false)}
        className={`${base} ${!invoiced ? "bg-success text-success-content shadow-sm" : idle}`}
      >
        Efectivo
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={invoiced}
        onClick={() => onChange(true)}
        className={`${base} ${invoiced ? "bg-warning text-warning-content shadow-sm" : idle}`}
      >
        Factura
      </button>
    </div>
  );
}
