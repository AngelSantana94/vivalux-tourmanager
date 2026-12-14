export function normalizeWhatsAppPhone(phone: string): string {
  return phone.replace(/\D/g, "");
}