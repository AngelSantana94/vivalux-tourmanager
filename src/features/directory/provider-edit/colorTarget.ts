import {
  HEX_RE,
  PROVIDER_SWATCHES,
  gradientCss,
  validGradient,
} from "../../../shared/domain/tours";

// Un color de agenda: sólido (gradient = false) o degradado de `count` colores.
export interface Target {
  gradient: boolean;
  count: 2 | 3;
  stops: [string, string, string];
}

export const asHex = (c: string | null | undefined) =>
  c && HEX_RE.test(c) ? c.toUpperCase() : null;

// Colores de relleno para los puntos del degradado que aún no se han elegido.
function fillerStops(first: string): [string, string, string] {
  const hexes = PROVIDER_SWATCHES.map((s) => s.hex.toUpperCase());
  const i = Math.max(0, hexes.indexOf(first.toUpperCase()));
  return [first, hexes[(i + 3) % hexes.length], hexes[(i + 6) % hexes.length]];
}

export function makeTarget(color: string, gradient: string[] | null): Target {
  const g = validGradient(gradient);
  if (g) {
    const up = g.map((c) => c.toUpperCase());
    const filler = fillerStops(up[0]);
    return {
      gradient: true,
      count: up.length as 2 | 3,
      stops: [up[0], up[1], up[2] ?? filler[2]],
    };
  }
  return { gradient: false, count: 2, stops: fillerStops(color) };
}

// Lo que se guarda: primer color + (si es degradado) la lista de 2-3 colores.
export const savedGradient = (t: Target) =>
  t.gradient ? t.stops.slice(0, t.count) : null;
export const signature = (t: Target) =>
  JSON.stringify([t.stops[0], savedGradient(t)]);

export const swatchBg = (t: Target) =>
  t.gradient ? gradientCss(t.stops.slice(0, t.count)) : t.stops[0];
