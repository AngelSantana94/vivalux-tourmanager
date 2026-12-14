// Arregla el prefijo internacional de un teléfono sin tocar el resto de dígitos.
//   "++32 477 12 34 56"  -> "+32 477 12 34 56"
//   "+0032 477 12 34 56" -> "+32 477 12 34 56"
//   "0032 477 12 34 56"  -> "+32 477 12 34 56"
//   "+ 32 477 12 34 56"  -> "+32 477 12 34 56"
// Un número sin prefijo ("34 624112912", "0477...") se devuelve igual (solo
// recortado): no se puede saber a qué país pertenece.
export function fixPhonePrefix(raw: string): string;
export function fixPhonePrefix(raw: string | null | undefined): string | null;
export function fixPhonePrefix(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const phone = raw.trim();
  if (phone === "") return phone;

  const m = phone.match(/^((?:\+\s*|0\s*0\s*)+)(.*)$/);
  if (!m) return phone;

  // Cualquier mezcla de "+" y "00" al principio es un solo prefijo internacional.
  return `+${m[2].trimStart()}`;
}
