import type { BillingTour, GuideLine } from "../../../shared/domain/billing";
import type { BillingExtra } from "../services/billingExtra.adapter";

export type PaymentFilter = "all" | "invoice" | "cash";
export const ALL_PROVIDERS = "__all__";

export interface Row {
  line: GuideLine;
  tour: BillingTour;
}

// Lo que se pinta en la tabla: un tour o un cobro extra (radios / a mano).
export type Item =
  | { type: "tour"; date: string; row: Row }
  | { type: "extra"; date: string; extra: BillingExtra };
