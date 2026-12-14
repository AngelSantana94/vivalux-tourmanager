import { CURRENT_PRODUCT, NEW_PRODUCT, PRODUCTS } from "./constants";
import {
  customLabel,
  customValue,
  type CustomOption,
  type Row,
} from "./rateRow";

// Desplegable de producto: "+ Nuevo producto" primero, luego los productos
// nuevos ya guardados (ciudad + tipo) y debajo los de siempre. Si la fila es
// un producto nuevo, enseña además los campos de ciudad y tipo.
export function ProductCell({
  row,
  customs,
  disabled,
  onPatch,
}: {
  row: Row;
  customs: CustomOption[];
  disabled?: boolean;
  onPatch: (patch: Partial<Row>) => void;
}) {
  const isCity = row.product === "city";
  const others = customs.filter(
    (c) => !(isCity && customValue(c) === customValue(row)),
  );

  function onChange(v: string) {
    if (v === CURRENT_PRODUCT) return;
    if (v === NEW_PRODUCT) {
      onPatch({ product: "city", city: "", tourType: "" });
    } else if (v.startsWith("c:")) {
      const c = customs.find((x) => customValue(x) === v);
      if (c) onPatch({ product: "city", city: c.city, tourType: c.tourType });
    } else {
      const product = PRODUCTS.find((x) => x.value === v)?.value;
      if (product) onPatch({ product, city: "", tourType: "" });
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <select
        className="select select-bordered h-11 w-full text-base md:h-9 md:min-h-0 md:text-sm"
        value={isCity ? CURRENT_PRODUCT : row.product}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Producto"
      >
        <option value={NEW_PRODUCT}>+ Nuevo producto</option>
        {isCity && (
          <option value={CURRENT_PRODUCT}>
            {row.city.trim() ? customLabel(row) : "Nuevo producto (sin ciudad)"}
          </option>
        )}
        {others.map((c) => (
          <option key={customValue(c)} value={customValue(c)}>
            {customLabel(c)}
          </option>
        ))}
        {PRODUCTS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>

      {isCity && (
        <div className="grid grid-cols-2 gap-1.5">
          <input
            list="rate-cities"
            className="input input-bordered h-9 min-h-0 text-sm"
            placeholder="Ciudad"
            value={row.city}
            disabled={disabled}
            onChange={(e) => onPatch({ city: e.target.value })}
            aria-label="Ciudad"
          />
          <input
            className="input input-bordered h-9 min-h-0 text-sm"
            placeholder="Tipo (opcional): 8h, 10h…"
            value={row.tourType}
            disabled={disabled}
            onChange={(e) => onPatch({ tourType: e.target.value })}
            aria-label="Tipo de tour"
          />
        </div>
      )}
    </div>
  );
}
