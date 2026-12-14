import type { BillingTour } from "./types";

// ─── FORMA DE COBRO (factura / efectivo) ──────────────────────────────────────
// El Tipo del tour casi nunca dice cómo se cobra; suele ir en las observaciones
// ("Se factura", "Cobrar en efectivo"...). Devuelve true = factura, false =
// efectivo, null = no se dice. Lo explícito en tipo/ciudad gana a las notas.
const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const NEGATED_INVOICE_RE = /\b(?:sin|no|nunca)\s+(?:se\s+)?(?:le\s+)?factur/;
const INVOICE_RE = /factur/;
const CASH_RE =
  /\b(?:efectivo|cash|metalico)\b|cobra(?:r|do)?\s+(?:al|a\s+el|en)\s+(?:el\s+)?guia/;

export function detectInvoicing(
  ...sources: (string | null | undefined)[]
): boolean | null {
  for (const raw of sources) {
    if (!raw) continue;
    const text = fold(raw);

    const cash = [text.search(CASH_RE), text.search(NEGATED_INVOICE_RE)].filter(
      (i) => i >= 0,
    );
    // Quita las negaciones ("sin factura") antes de buscar "factura".
    const inv = text
      .replace(new RegExp(NEGATED_INVOICE_RE, "g"), " ")
      .search(INVOICE_RE);

    if (inv >= 0 && cash.length === 0) return true;
    if (inv < 0 && cash.length > 0) return false;
    if (inv >= 0 && cash.length > 0) {
      // Dice las dos cosas: vale la que aparece primero.
      return inv < Math.min(...cash);
    }
  }
  return null;
}

// Valor de la columna "Facturar" (to_invoice): "Sí", "Factura", "x" → factura;
// "No", "Efectivo" → efectivo; vacío o raro → null (se mira el texto).
export function parseInvoiceFlag(
  raw: string | null | undefined,
): boolean | null {
  if (!raw) return null;
  const v = fold(raw).trim();
  if (v === "" || v === "-") return null;
  if (/^(no|false|0|n|efectivo|cash|cobrar)/.test(v)) return false;
  if (/^(si|yes|true|1|x|factur)/.test(v)) return true;
  return detectInvoicing(raw);
}

/**
 * ¿Se factura este tour? Columna Facturar → tipo/ciudad → visita → notas.
 * Si nadie dice nada, efectivo (como antes).
 */
export function resolveWantsInvoice(
  toInvoice: string | null | undefined,
  tourType: string | null | undefined,
  city: string | null | undefined,
  visit: string | null | undefined,
  notes: string | null | undefined,
): boolean {
  return (
    parseInvoiceFlag(toInvoice) ??
      detectInvoicing(`${tourType ?? ""} ${city ?? ""}`, visit, notes) ??
      false
  );
}

export const wantsInvoiceFor = (tour: BillingTour): boolean =>
  resolveWantsInvoice(
    tour.toInvoice,
    tour.tourType,
    tour.city,
    tour.visit,
    tour.notes,
  );
