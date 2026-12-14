import type { DatosEmpresa } from "./types";

export const str = (v: unknown): string => (typeof v === "string" ? v : "");

// ⚠️ Convierte una fila de admin_vouchers en datos de empresa. Si tus columnas
// se llaman distinto, este es el único sitio que hay que ajustar.
export function filaAEmpresa(fila: Record<string, unknown>): DatosEmpresa {
  let docTipo: "CIF" | "NIF" = str(fila.doc_tipo) === "NIF" ? "NIF" : "CIF";
  let docNumero = str(fila.doc_numero);

  // Si doc_numero viniera con el prefijo ("CIF B123"), se separa.
  const m = docNumero.match(/^(CIF|NIF)\s*[:\-]?\s*(.*)$/i);
  if (m && !fila.doc_tipo) {
    docTipo = m[1].toUpperCase() as "CIF" | "NIF";
    docNumero = m[2];
  }

  return {
    razonSocial: str(fila.razon_social),
    direccion: str(fila.direccion),
    ciudad: str(fila.ciudad),
    codigoPostal: str(fila.codigo_postal),
    docTipo,
    docNumero,
  };
}
