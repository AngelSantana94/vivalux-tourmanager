import type { GuideLine } from "../../shared/domain/billing";

// Una fila guía–tour tiene comisión por cobrar/entregar si cuenta, tiene tarifa
// y es de efectivo (comisión distinta de null). Factura, "Sin tarifa" y "ya
// contado en otro tour" no se cobran. Misma regla en la vista de la admin y en
// la del guía.
export const isCollectable = (l: GuideLine) =>
  l.counted && l.fin.rated && l.fin.commission !== null;
