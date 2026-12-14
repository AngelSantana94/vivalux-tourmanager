// Marca de "tour sin guía": triángulo en la esquina superior derecha de la
// tarjeta, con degradado rojo-naranja, filo blanco y una persona con "!" dentro.
//
//  · Va DENTRO de la tarjeta: la tarjeta necesita `relative overflow-hidden`
//    para que el redondeo de su esquina recorte el triángulo.
//  · No recibe clics (pointer-events-none): tocar la tarjeta sigue abriendo el
//    tour y el arrastre del tablero no se ve afectado.
//  · Tamaño: 36 en la tarjeta de semana, 50 en la del día (móvil).
//
// La condición para mostrarlo (solo admin + isTourWithoutGuide) la decide quien
// lo usa; este componente solo dibuja.

const CLIP = "polygon(100% 0, 0 0, 100% 100%)";

export default function NoGuideCorner({ size = 36 }: { size?: number }) {
  const outer = size + 3; // el filo blanco asoma 3 px por la diagonal
  const glyph = Math.round(size * 0.36); // 36 → 13 px, 50 → 18 px
  const offset = Math.max(3, Math.round(size * 0.115));

  return (
    <span
      role="img"
      aria-label="Sin guía asignado"
      className="pointer-events-none absolute top-0 right-0"
      style={{ width: outer, height: outer }}
    >
      <span
        className="absolute top-0 right-0 bg-white/95"
        style={{ width: outer, height: outer, clipPath: CLIP }}
      />
      <span
        className="absolute top-0 right-0"
        style={{
          width: size,
          height: size,
          clipPath: CLIP,
          background:
            "linear-gradient(to bottom left, #991b1b 0%, #dc2626 45%, #f97316 100%)",
        }}
      />
      {/* Silueta de persona (como UserPlus de lucide) con "!" en lugar del "+" */}
      <svg
        viewBox="0 0 24 24"
        width={glyph}
        height={glyph}
        fill="none"
        stroke="#fff"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="absolute"
        style={{ top: offset, right: offset }}
        aria-hidden="true"
      >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <line x1="19" y1="4.5" x2="19" y2="11.5" />
        <line x1="19" y1="16" x2="19" y2="16.01" />
      </svg>
    </span>
  );
}
