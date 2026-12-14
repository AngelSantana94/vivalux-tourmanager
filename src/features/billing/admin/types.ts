import type {
  BillingTour,
  GuideLine,
  TourBilling,
} from "../../../shared/domain/billing";

// Sumas de una fila de la tabla proveedor → operador.
// `commission`, `collected` y `pending` son null mientras no haya nada que
// mostrar (operador con factura o sin comisión por cobrar).
export interface Sums {
  tours: number;
  total: number;
  guide: number;
  commission: number | null;
  collected: number | null;
  pending: number | null;
}

export interface OperatorRow extends Sums {
  key: string;
  name: string;
}

export interface ProviderGroup extends Sums {
  key: string;
  name: string;
  hasProvider: boolean;
  operators: OperatorRow[];
}

// Alquiler de radios de un guía en un tour, con sus importes ya calculados.
// Forma parte de las ganancias del tour (suma en totales y KPIs), pero todavía
// no tiene seguimiento de cobro de comisión.
export interface RadioLine {
  id: string;
  tour: BillingTour;
  guideName: string | null;
  quantity: number;
  invoiced: boolean;
  total: number;
  guide: number;
  commission: number | null;
}

// Una fila de la tabla de detalle: un guía en un tour, el tour solo (si no
// tiene a nadie asignado) o un alquiler de radios de ese tour.
export interface DetailRow {
  key: string;
  tour: BillingTour;
  bill: TourBilling;
  line: GuideLine | null;
  radio: RadioLine | null;
  /** Primera fila del tour: lleva la línea gruesa de separación. */
  first: boolean;
}
