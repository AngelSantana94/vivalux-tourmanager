// Saludo inicial de Mila (mensaje local, no se guarda ni se manda al modelo).
export const GREETING = (name?: string | null) =>
  `¡Hola${name ? ", " + name : ""}! Soy Mila. Pídeme tours, guías (también por idioma) y su disponibilidad, tours sin guía o sin confirmar, tickets, vacaciones, asignaciones, la facturación del mes, el extracto de un guía en cualquier periodo o los alquileres de radios. Guardo nuestras conversaciones en el historial.`;
