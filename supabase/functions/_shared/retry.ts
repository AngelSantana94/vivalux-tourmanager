// Reintentos con espera exponencial para llamadas a Google.
// Ubicación: supabase/functions/_shared/retry.ts

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Ejecuta `fn` y, si lanza un error, la repite con espera exponencial
 * (0,5s, 1s, 2s...). Pensado para obtener el token de Google, donde un
 * 503 puntual no debe tumbar toda la función.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 4,
  baseMs = 500,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        console.warn(
          `Reintento ${i + 1}/${attempts - 1}:`,
          err instanceof Error ? err.message : err,
        );
        await sleep(baseMs * 2 ** i);
      }
    }
  }
  throw lastErr;
}

/**
 * fetch que reintenta ante errores de red, 5xx y 429.
 * Cualquier otra respuesta (200, 404, 410, 401...) se devuelve tal cual
 * para que el código que llama decida qué hacer.
 * Solo usar con peticiones idempotentes (GET, PATCH).
 */
export async function fetchRetry(
  url: string,
  init: RequestInit,
  attempts = 4,
  baseMs = 500,
): Promise<Response> {
  let lastRes: Response | null = null;
  let lastErr: unknown;

  for (let i = 0; i < attempts; i++) {
    if (i > 0) await sleep(baseMs * 2 ** (i - 1));
    try {
      const res = await fetch(url, init);
      if (res.ok || (res.status < 500 && res.status !== 429)) return res;
      await lastRes?.body?.cancel();
      lastRes = res;
      lastErr = undefined;
    } catch (err) {
      lastErr = err;
      lastRes = null;
    }
  }

  if (lastRes) return lastRes;
  throw lastErr;
}