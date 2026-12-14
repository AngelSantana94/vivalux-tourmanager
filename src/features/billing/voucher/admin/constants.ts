import type { Emisor } from "../../services/adminVoucher.adapter";
import type { CompanyForm } from "./types";

export const MAX_ITEMS = 4;
export const MAX_GUIDES = 2;

export const EMISOR_VACIO: Emisor = {
  nombre: "",
  btw: "",
  email: "",
  telefono: "",
  ciudad: "",
};

export const EMPRESA_VACIA: CompanyForm = {
  empresa: "",
  razonSocial: "",
  direccion: "",
  ciudad: "",
  codigoPostal: "",
  docTipo: "CIF",
  docNumero: "",
};
