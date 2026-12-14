// Vistas que puede mostrar el panel. Lo usan DashboardLayout, Sidebar y
// MobileMenu; vive aquí para que ninguno tenga que importar del otro.
export type ActiveView =
  | "calendario"
  | "metricas"
  | "disponibilidad"
  | "guias"
  | "facturacion"
  | "voucher"
  | "voucheradmin"
  | "directorio"
  | "tickets";