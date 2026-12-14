// Constantes y estilos compartidos por las piezas de la pantalla de login.

export type Mode = "login" | "signup";

export const MIN_PASSWORD = 6;

// Validación sencilla de formato de email (evita typos tipo "ignacio@gmail").
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ── Soporte (formulario de ayuda) ──
// Se envía desde el frontend con FormSubmit (https://formsubmit.co), sin
// backend propio. La PRIMERA vez que alguien envíe el formulario, FormSubmit
// te manda un email de activación a esta dirección: pulsa el enlace y listo.
// Después te mandan un identificador aleatorio: sustituye SUPPORT_EMAIL por
// ese identificador para no dejar tu email visible en el código de la web.
export const SUPPORT_EMAIL = "ignaciosantana373@gmail.com";
export const SUPPORT_ENDPOINT = `https://formsubmit.co/ajax/${SUPPORT_EMAIL}`;
export const MAX_FILES = 3;
export const MAX_TOTAL_BYTES = 8 * 1024 * 1024; // FormSubmit admite 10 MB en total

// Páginas legales (Google las exige públicas y accesibles sin iniciar sesión).
// Se abren en una pestaña nueva; las rutas se resuelven en App.tsx.
export const LEGAL_LINKS = {
  cookies: "/cookies",
  privacy: "/privacy",
  terms: "/terms",
} as const;

export const LEGAL_ORDER = ["cookies", "privacy", "terms"] as const;

// Si el guía llega con un enlace de recuperación caducado o ya usado,
// Supabase lo redirige con "error_code=otp_expired". Se lee al cargar el
// módulo, antes de que nada pueda limpiar la URL.
export const HAD_EXPIRED_LINK =
  typeof window !== "undefined" &&
  /error_code=otp_expired/.test(
    window.location.hash + window.location.search,
  );

export const INPUT_CLASS =
  "w-full bg-[var(--bg-card)] text-gray-800 placeholder-gray-400 text-xs py-2.5 pl-10 rounded-xl border border-transparent focus:border-[var(--primary)] focus:bg-white focus:outline-none transition-all";

export const TEXTAREA_CLASS =
  "w-full bg-[var(--bg-card)] text-gray-800 placeholder-gray-400 text-xs p-3 rounded-xl border border-transparent focus:border-[var(--primary)] focus:bg-white focus:outline-none transition-all resize-none";

export const BUTTON_CLASS =
  "w-full py-3.5 text-sm font-medium rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50";

export const PRIMARY_BUTTON_CLASS = `${BUTTON_CLASS} bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white shadow-md hover:shadow-lg`;

export const FEATURES = [
  {
    key: "manage",
    path: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  },
  {
    key: "group",
    path: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  },
  { key: "pocket", path: "M12 18l9-5-9-5-9 5 9 5z" },
] as const;

// Imagen de fondo (móvil y columna izquierda de escritorio).
export const HERO_IMAGE =
  "https://images.unsplash.com/photo-1513581166391-887a96ddeafd?q=80&w=1600&auto=format&fit=crop";
