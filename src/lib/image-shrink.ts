export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
const NATIVE = new Set(["image/png", "image/jpeg", "image/webp"]);
const blobOf = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/** true si el navegador puede enviarla tal cual: tipo admitido y dentro del límite. */
export const imageFits = (file: File, maxBytes: number) => NATIVE.has(file.type) && file.size <= maxBytes;

/**
 * Prepara una foto en el dispositivo: la reduce y la convierte a JPEG hasta que quepa en el límite. También convierte
 * formatos que el navegador sabe leer pero el servidor no (por ejemplo HEIC en Safari). Lanza si no es una imagen legible.
 */
export async function shrinkImage(file: File, maxBytes: number, maxSide = 1600): Promise<File> {
  if (imageFits(file, maxBytes)) return file;
  const bitmap = await createImageBitmap(file);
  let side = maxSide;
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await blobOf(canvas, attempt < 2 ? 0.85 : 0.7);
      if (blob && blob.size <= maxBytes)
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
      side = Math.round(side * 0.75);
    }
  } finally {
    bitmap.close();
  }
  throw new Error("La imagen no cabe en el límite");
}
