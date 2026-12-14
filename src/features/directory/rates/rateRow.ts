import type { OperatorRate, RateProduct } from "../services/directory.types";
import { PRODUCTS } from "./constants";

export interface Row {
  key: string;
  product: RateProduct;
  invoiced: boolean;
  price: string;
  guide: string;
  /** Solo en product "city". */
  city: string;
  /** Solo en product "city" (opcional). */
  tourType: string;
}

export interface CustomOption {
  city: string;
  tourType: string;
}

export const customLabel = (c: CustomOption) =>
  c.tourType ? `${c.city} · ${c.tourType}` : c.city;
export const customValue = (c: CustomOption) => `c:${c.city}|${c.tourType}`;

export const num = (s: string) => Number(s.trim().replace(",", "."));
export const eur = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    n,
  );

let uid = 0;
export const newKey = () => `r${++uid}`;

// En factura y en radio, el guía recibe lo mismo que el importe.
export const mirrors = (r: Row) => r.invoiced;
export const guideOf = (r: Row) => (mirrors(r) ? num(r.price) : num(r.guide));

export function commissionText(r: Row): string {
  if (r.invoiced) return "—";
  const price = num(r.price);
  const guide = num(r.guide);
  if (!r.price.trim() || !r.guide.trim()) return "";
  if (!Number.isFinite(price) || !Number.isFinite(guide)) return "";
  return eur(price - guide);
}

export const toRow = (r: OperatorRate): Row => ({
  key: newKey(),
  product: r.product,
  invoiced: r.invoiced,
  price: String(r.price),
  guide: String(r.guide_pay),
  city: r.city ?? "",
  tourType: r.tour_type ?? "",
});

export const signature = (rows: Row[]) =>
  JSON.stringify(
    rows.map((r) => [
      r.product,
      r.invoiced,
      num(r.price),
      guideOf(r),
      r.city.trim().toLowerCase(),
      r.tourType.trim().toLowerCase(),
    ]),
  );

export function validate(name: string, rows: Row[]): string | null {
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.product === "city" && !r.city.trim()) {
      return `${name}: una tarifa nueva necesita ciudad.`;
    }

    const price = num(r.price);
    if (!r.price.trim() || !Number.isFinite(price) || price <= 0) {
      return `${name}: cada tarifa necesita un importe mayor que 0.`;
    }
    if (!mirrors(r) && !r.guide.trim()) {
      return `${name}: falta el pago al guía en una tarifa en efectivo.`;
    }
    const guide = guideOf(r);
    if (!Number.isFinite(guide) || guide < 0 || guide > price) {
      return `${name}: el pago al guía debe estar entre 0 y el importe cobrado.`;
    }

    const k = `${r.product}|${r.invoiced}|${r.city.trim().toLowerCase()}|${r.tourType.trim().toLowerCase()}`;
    if (seen.has(k)) {
      const label =
        r.product === "city"
          ? customLabel(r)
          : (PRODUCTS.find((p) => p.value === r.product)?.label ?? r.product);
      return `${name}: hay dos tarifas iguales (${label}, ${r.invoiced ? "Factura" : "Efectivo"}).`;
    }
    seen.add(k);
  }
  return null;
}
