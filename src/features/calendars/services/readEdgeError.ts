// supabase-js solo dice "Edge Function returned a non-2xx status code"; el
// mensaje útil viaja en el cuerpo de la respuesta.
export async function readEdgeError(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const body = (await ctx.json()) as { error?: unknown } | null;
      if (body?.error) return String(body.error);
    } catch {
      // cuerpo no JSON: se usa el mensaje genérico
    }
  }
  return error instanceof Error ? error.message : "Error inesperado";
}
