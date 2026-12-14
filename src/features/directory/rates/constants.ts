import type { RateProduct } from "../services/directory.types";

// Los seis productos de siempre. El producto nuevo ("city") no sale aquí: se
// crea con "+ Nuevo producto" y, una vez guardado, aparece en la lista.
export const PRODUCTS: { value: RateProduct; label: string }[] = [
  { value: "brujas", label: "Brujas" },
  { value: "gante", label: "Gante" },
  { value: "two_cities", label: "2 ciudades (Gante + Brujas)" },
  { value: "night", label: "Nocturna Brujas" },
  { value: "any", label: "Cualquiera" },
  { value: "radio", label: "Alquiler de radio (por radio)" },
];

export const DEFAULT_RADIO_PRICE = 2;

// Valores especiales del desplegable de producto.
export const NEW_PRODUCT = "__new__";
export const CURRENT_PRODUCT = "__current__";
