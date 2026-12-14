// ─── COLOR POR PROVEEDOR (solo 3) ───────────────────────────────────────────
// Mismos UUIDs, mismo orden y mismos colores que BoardWeek.tsx y BoardDay.tsx.
// Si ya tienes este helper en otro archivo, borra este y ajusta el import en
// GuideTourCard.tsx para que apunte al tuyo.
const PROVIDER_ORDER: string[] = [
  "be3caa85-f4f2-4d3f-b089-bc4de92dbea4", // el más frecuente
  "4b751fd2-9c8a-483c-9eaf-db9d6d60549b",
  "f10434fa-147d-4a4f-9b19-1aff4cddc2bc",
];

const PROVIDER_COLORS = ["#4F46E5", "#EAB308", "#A78BFA"];

const FALLBACK_PALETTE = [
  "#0EA5E9",
  "#059669",
  "#D97706",
  "#DB2777",
  "#7C3AED",
  "#DC2626",
  "#0D9488",
];

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function providerColor(providerId: string | null | undefined): string {
  if (!providerId) return "#6B7280"; // gris genérico, tour sin proveedor
  const fixedIndex = PROVIDER_ORDER.indexOf(providerId);
  return fixedIndex !== -1
    ? PROVIDER_COLORS[fixedIndex]
    : FALLBACK_PALETTE[hashString(providerId) % FALLBACK_PALETTE.length];
}
