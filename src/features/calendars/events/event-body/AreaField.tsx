// Campo de texto de varias líneas para las filas largas (itinerarios, punto de
// encuentro de Bruselas, horas de llegada…).
export default function AreaField({
  value,
  onChange,
  rows = 3,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows}
      placeholder={placeholder}
      className="textarea textarea-bordered textarea-sm flex-1 w-full min-w-0 rounded-xl bg-base-100 leading-snug"
    />
  );
}
