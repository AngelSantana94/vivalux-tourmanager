import type { VoucherFormData } from "./types";

export const SURFACE = "bg-base-100 [html[data-theme='light']_&]:bg-white";

export const OPCION_NUEVA = "__nueva__";

export const CAMPOS_VACIOS: VoucherFormData = {
  empresa: "",
  nif: "",
  direccion: "",
  cpCiudad: "",
  guiaTour: "",
  concepto: "",
  importe: "",
  pax: "",
  guiaEncargado: "",
};
