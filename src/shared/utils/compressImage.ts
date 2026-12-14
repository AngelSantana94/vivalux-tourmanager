export interface CompressOptions {
  maxDimension: number;
  quality: number;
}

/**
 * Redibuja la imagen en un canvas a un tamaño máximo y la reexporta como
 * JPEG. Si no es una imagen (p.ej. un PDF) o el navegador no puede
 * decodificarla, devuelve el archivo original: nunca bloquea la subida.
 */
export async function compressImage(
  file: File,
  { maxDimension, quality }: CompressOptions,
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(file);
    const src = objectUrl;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen"));
      el.src = src;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.round(img.width * scale);
    const height = Math.round(img.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas no disponible");
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (!blob) throw new Error("No se pudo comprimir la imagen");

    const newName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], newName, { type: "image/jpeg" });
  } catch (err) {
    // p.ej. un HEIC que el navegador no sepa decodificar: se sube el original.
    console.warn("No se pudo comprimir la imagen, se sube el original:", err);
    return file;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
