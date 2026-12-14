import {
  cityLabel,
  type GuideLine,
  type RateEntry,
  type RateOverride,
} from "../../../shared/domain/billing";

export const eur = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});

const PRODUCT_LABEL: Record<string, string> = {
  brujas: "Brujas",
  gante: "Gante",
  two_cities: "Dos ciudades",
  night: "Nocturno",
  any: "Cualquiera",
  city: "Ciudad",
};

export const rateKey = (o: RateOverride) =>
  `${o.product}|${o.city ?? ""}|${o.tourType ?? ""}|${o.invoiced ? 1 : 0}`;

export const rateLabel = (r: RateEntry) =>
  [
    r.city || PRODUCT_LABEL[r.product] || r.product,
    r.tourType,
    r.invoiced ? "Factura" : "Efectivo",
  ]
    .filter(Boolean)
    .join(" · ") + ` — ${eur.format(r.guide)}`;

export function sourceLabel(line: GuideLine): string {
  if (line.source === "override") return "Tarifa manual";
  if (line.source === "scope") return `Solo ${cityLabel(line.scope)}`;
  return "Tarifa del tour";
}
