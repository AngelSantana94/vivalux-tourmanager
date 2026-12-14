// Selector de opciones tipo píldora (sustituye a radios / selects).
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; dot?: string }[];
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid gap-1 p-1 rounded-xl bg-base-content/8"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={[
            "cursor-pointer flex items-center justify-center gap-2 h-9 rounded-lg text-[13px] font-semibold transition",
            value === o.value
              ? "bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm"
              : "opacity-60 hover:opacity-100",
          ].join(" ")}
        >
          {o.dot && (
            <span
              className="w-3 h-3 rounded-full ring-1 ring-black/10"
              style={{ background: o.dot }}
            />
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}
