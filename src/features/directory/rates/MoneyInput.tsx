export function MoneyInput({
  value,
  disabled,
  label,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  label: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      className="input input-bordered h-11 w-full text-right text-base md:h-9 md:min-h-0 md:max-w-[7rem] md:text-sm"
      placeholder="0"
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
