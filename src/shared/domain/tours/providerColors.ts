import type { CSSProperties } from "react";

// ─── COLOR POR PROVEEDOR (solo 3) ───────────────────────────────────────────
// Mismos UUIDs, mismo orden y mismos colores que BoardWeek.tsx y BoardDay.tsx.
// Única fuente: BoardWeek, BoardDay y guides/GuideTourCard importan de aquí
// (se fusionó el duplicado provisional de guides/ProviderColor.ts).
const PROVIDER_ORDER: string[] = [
  "be3caa85-f4f2-4d3f-b089-bc4de92dbea4", // el más frecuente (564 tours)
  "4b751fd2-9c8a-483c-9eaf-db9d6d60549b", // 13 tours
  "f10434fa-147d-4a4f-9b19-1aff4cddc2bc", // 3 tours
];

const PROVIDER_COLORS = ["#4F46E5", "#EAB308", "#A78BFA"]; //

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

// `dbColor` = providers.color (lo que la coordinadora eligió en Directorio, con
// el lápiz). Si existe y es un #RRGGBB válido manda; si no, se usan los colores
// de siempre (los 3 fijos y la paleta de reserva), así nada cambia hasta que
// alguien edite un proveedor.
export function providerColor(
  providerId: string | null | undefined,
  dbColor?: string | null,
): string {
  if (dbColor && HEX_RE.test(dbColor)) return dbColor;
  if (!providerId) return "#6B7280"; // gris genérico, tour sin proveedor
  const fixedIndex = PROVIDER_ORDER.indexOf(providerId);
  return fixedIndex !== -1
    ? PROVIDER_COLORS[fixedIndex]
    : FALLBACK_PALETTE[hashString(providerId) % FALLBACK_PALETTE.length];
}

// Proveedores con dos colores: uno para la agenda de Brujas y otro para la de
// Bruselas (hoy, Bespoke). En el resto, un único color vale para las dos.
export function hasAgendaColors(name: string | null | undefined): boolean {
  return !!name && normName(name) === "bespoke";
}

// Color con el que se pinta un tour: el de su agenda si el proveedor tiene dos
// colores y es del Sheet de Bruselas; si no, el color único del proveedor.
export function eventProviderColor(
  meta: Record<string, unknown> | null | undefined,
): string {
  const m = meta ?? {};
  const brussels = isBruselasSheet(m.sheetSource as string | null | undefined);
  const bruselasColor = m.providerColorBruselas as string | null | undefined;
  const base = m.providerColorHex as string | null | undefined;
  return providerColor(
    m.providerId as string | null | undefined,
    brussels && bruselasColor && HEX_RE.test(bruselasColor)
      ? bruselasColor
      : base,
  );
}

// Degradado elegido para el tour (2 o 3 colores) o null si es sólido. Igual que el
// color: en proveedores con dos colores, la agenda de Bruselas usa el suyo.
export function eventProviderGradient(
  meta: Record<string, unknown> | null | undefined,
): string[] | null {
  const m = meta ?? {};
  const brussels = isBruselasSheet(m.sheetSource as string | null | undefined);
  const g =
    brussels && m.providerColorBruselas
      ? m.providerGradientBruselas
      : m.providerGradient;
  return validGradient(g);
}

export function validGradient(g: unknown): string[] | null {
  return Array.isArray(g) &&
    (g.length === 2 || g.length === 3) &&
    g.every((c) => typeof c === "string" && HEX_RE.test(c))
    ? (g as string[])
    : null;
}

export function gradientCss(stops: string[], angle = 100): string {
  return `linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

export const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

// Colores del selector (Directorio). Firmes, de tono "empresa": sin pasteles,
// para que el texto blanco de las tarjetas se lea siempre. Los 3 primeros son
// los que ya usaban los proveedores fijos.
export const PROVIDER_SWATCHES: { name: string; hex: string }[] = [
  { name: "Índigo", hex: "#4F46E5" },
  { name: "Amarillo", hex: "#EAB308" },
  { name: "Malva", hex: "#A78BFA" },
  { name: "Azul", hex: "#2563EB" },
  { name: "Cielo", hex: "#0EA5E9" },
  { name: "Turquesa", hex: "#0D9488" },
  { name: "Esmeralda", hex: "#059669" },
  { name: "Lima", hex: "#65A30D" },
  { name: "Ámbar", hex: "#D97706" },
  { name: "Rojo", hex: "#DC2626" },
  { name: "Rosa", hex: "#DB2777" },
  { name: "Fucsia", hex: "#C026D3" },
  { name: "Pizarra", hex: "#475569" },
  { name: "Café", hex: "#92400E" },
];

// Estilo de fondo de las tarjetas / banners según el proveedor.
//  · Vivalux (dueño de la app): tarjeta especial con degradado verde oscuro →
//    claro (verdes de la marca) y un destello dorado en la esquina oscura. El
//    dorado es "oro" desaturado, a propósito lejos del amarillo de Visolume.
//    Lleva un filo dorado fino para que se vea también en tema oscuro.
//  · Tours del Sheet de Bruselas (tours.sheet_source = "bruselas"): su color de
//    proveedor de siempre, que por la derecha se degrada hacia un rosa
//    empolvado (más firme que un crema, para que no se vea blanquecino). Se distinguen de los de Brujas sin cambiar el color del proveedor.
//  · Resto: el color sólido de siempre.
// Un degradado va en `background`, no en `backgroundColor`: por eso se usa esta
// función en vez de pasar el color directamente al style.

const GOLD_LIGHT = "222, 184, 92";
const GOLD_DARK = "184, 146, 58";

export const VIVALUX_BACKGROUND = [
  `radial-gradient(90% 120% at 0% 0%, rgba(${GOLD_LIGHT}, 0.95) 0%, rgba(${GOLD_DARK}, 0.55) 22%, rgba(${GOLD_DARK}, 0) 52%)`,
  "linear-gradient(135deg, #0a4235 0%, #14604c 55%, #258463 100%)",
].join(", ");

// Rosa crema del degradado de Bruselas. Si lo quieres más suave o más fuerte,
// cambia solo este color (o el 40% de `bruselasBackground`).
const BRUSELAS_TINT = "#D9918A";

function bruselasBackground(solidColor: string): string {
  return `linear-gradient(100deg, ${solidColor} 0%, ${solidColor} 40%, ${BRUSELAS_TINT} 100%)`;
}

const normName = (s: string) => norm(s);
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function isVivaluxProvider(name: string | null | undefined): boolean {
  return !!name && norm(name) === "vivalux";
}

export function isBruselasSheet(
  sheetSource: string | null | undefined,
): boolean {
  return !!sheetSource && norm(sheetSource) === "bruselas";
}

// `sheetSource` = meta.sheetSource del evento ("brujas" | "bruselas" | null).
// Es opcional: sin él (o con otro valor) todo queda como antes.
// `gradient` = degradado elegido en Directorio (2-3 colores). Si viene, manda
// sobre el sólido y sobre el fundido rosa de Bruselas.
export function providerCardStyle(
  providerName: string | null | undefined,
  solidColor: string,
  sheetSource?: string | null,
  gradient?: string[] | null,
): CSSProperties {
  // Vivalux siempre gana: su tarjeta especial no se toca.
  if (isVivaluxProvider(providerName)) {
    return {
      background: VIVALUX_BACKGROUND,
      outline: `1px solid rgba(${GOLD_LIGHT}, 0.5)`,
      outlineOffset: "-1px",
    };
  }
  const grad = validGradient(gradient);
  if (grad) {
    return {
      background: gradientCss(grad),
      textShadow: "0 1px 2px rgba(0,0,0,0.30)",
    };
  }
  if (isBruselasSheet(sheetSource)) {
    return {
      background: bruselasBackground(solidColor),
      // Una sombra fina mantiene legible el texto blanco (pax, estado...) que
      // queda encima del rosa.
      textShadow: "0 1px 2px rgba(0,0,0,0.30)",
    };
  }
  return { backgroundColor: solidColor };
}
