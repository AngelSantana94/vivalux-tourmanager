// Datos de una empresa ya registrada (salen del último voucher de esa empresa).
export interface DatosEmpresa {
  razonSocial: string;
  direccion: string;
  ciudad: string;
  codigoPostal: string;
  docTipo: "CIF" | "NIF";
  docNumero: string;
}

// Bloque TO del formulario: la empresa y sus datos fiscales.
export interface CompanyForm extends DatosEmpresa {
  empresa: string;
}

export interface Descripcion {
  texto: string;
  importe: string;
}
