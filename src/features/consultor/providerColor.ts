// Color de la tarjeta de tour según el proveedor.
// TODO: es una copia de la paleta de BoardDay / BoardWeek ("mantener
// sincronizado"). Al migrar shared/domain/tours/providerColors.ts, sustituir
// este archivo por esa fuente única y borrarlo.
const PROVIDER_COLORS: Record<string, string> = {
  "be3caa85-f4f2-4d3f-b089-bc4de92dbea4": "#4F46E5",
  "4b751fd2-9c8a-483c-9eaf-db9d6d60549b": "#EAB308", // Visolume
  "f10434fa-147d-4a4f-9b19-1aff4cddc2bc": "#A78BFA",
};
const NO_PROVIDER_COLOR = "#6B7280";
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

export function cardColor(providerId: string | null | undefined): string {
  if (!providerId) return NO_PROVIDER_COLOR;
  return (
    PROVIDER_COLORS[providerId] ??
    FALLBACK_PALETTE[hashString(providerId) % FALLBACK_PALETTE.length]
  );
}
