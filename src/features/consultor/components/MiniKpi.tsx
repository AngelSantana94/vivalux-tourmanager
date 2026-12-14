// Cifra pequeña con etiqueta (bloque de facturación).
export default function MiniKpi({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-base-content/10 bg-base-100 p-2.5 min-w-0">
      <span className="text-[9px] font-bold uppercase tracking-widest opacity-40 block truncate">
        {label}
      </span>
      <div className="flex items-end gap-1.5 mt-1 min-w-0">
        <span className="text-lg font-black leading-none truncate">
          {value}
        </span>
        {sub && <span className="text-[10px] opacity-40 shrink-0">{sub}</span>}
      </div>
    </div>
  );
}
