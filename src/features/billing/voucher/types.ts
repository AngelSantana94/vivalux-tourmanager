export interface VoucherView {
  id: string;
  pdfUrl: string;
  numero: string;
  empresa: string;
}

export interface TourOption {
  id: string;
  label: string;
  locked: string | null; // motivo si no se puede añadir
  hasVoucher: boolean;
}

export interface VoucherFormData {
  empresa: string;
  nif: string;
  direccion: string;
  cpCiudad: string;
  guiaTour: string;
  concepto: string;
  importe: string;
  pax: string;
  guiaEncargado: string;
}

export interface DatosEmpresa {
  nif: string;
  direccion: string;
  cpCiudad: string;
  concepto: string;
  guiaEncargado: string;
}

export type Tab = "voucher" | "history";
