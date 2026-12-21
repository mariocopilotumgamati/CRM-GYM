import "server-only";
import sharp from "sharp";
import { AppError } from "@/lib/errors";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/lib/product-image";

const FORMATS = new Set(["png", "jpeg", "webp"]);
/** PNG, JPG o WebP sin animación. Se decodifica y se vuelve a codificar como PNG de 600 px como máximo, sin metadatos. */
export async function prepareProductImage(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > MAX_PRODUCT_IMAGE_BYTES)
    throw new AppError("FILE_SIZE", "La foto debe pesar como máximo 2 MB.", 400);
  try {
    const image = sharp(bytes, { failOn: "warning", limitInputPixels: 16_777_216 });
    const metadata = await image.metadata();
    if (!FORMATS.has(metadata.format ?? "") || (metadata.pages ?? 1) !== 1) throw new Error("Unsupported image");
    return new Uint8Array(
      await image
        .rotate()
        .flatten({ background: "#ffffff" })
        .resize(600, 600, { fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer(),
    );
  } catch {
    throw new AppError("FILE_TYPE", "Usa una imagen PNG, JPG o WebP válida de hasta 16 megapíxeles.", 400);
  }
}
