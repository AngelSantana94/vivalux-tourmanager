// API pública de la sección Facturación. El resto de secciones (y el layout)
// importan solo de aquí; nunca de sus carpetas internas.
export { default as BillingView } from "./components/BillingView";
export { default as Voucher } from "./voucher/GenerarVoucher";
export { default as VoucherAdmin } from "./voucher/admin";