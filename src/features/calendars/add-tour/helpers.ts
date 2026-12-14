// ─── UTILIDADES DE LOS MODALES DE IMPORTACIÓN (PDF y documento) ─────────────

// Mensaje de un error desconocido, o `fallback` si no es un Error.
export const errText = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;

// Archivo -> base64 sin el prefijo "data:...;base64," (lo que espera la edge).
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("No pude leer el archivo."));
    reader.readAsDataURL(file);
  });
}
