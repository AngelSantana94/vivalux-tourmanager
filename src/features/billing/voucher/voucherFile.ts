import type { VoucherView } from "./types";

const safe = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

export const fileNameOf = (v: VoucherView) =>
  `Voucher_${safe(v.empresa) || "Pago"}_${safe(v.numero)}.pdf`;

export const todayBrussels = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(
    new Date(),
  );
