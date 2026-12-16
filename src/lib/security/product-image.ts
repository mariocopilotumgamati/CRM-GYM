import "server-only";
import sharp from "sharp";
import { AppError } from "@/lib/errors";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/lib/product-image";

/** Solo PNG. Se vuelve a codificar a 600 px como máximo, sin metadatos. */
export async function preparePng(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > MAX_PRODUCT_IMAGE_BYTES)
    throw new AppError("FILE_SIZE", "La foto debe pesar como máximo 1 MB.", 400);
  try {
    const image = sharp(bytes, { failOn: "warning", limitInputPixels: 16_777_216 });
    if ((await image.metadata()).format !== "png") throw new Error("Not PNG");
    return new Uint8Array(await image.resize(600, 600, { fit: "inside", withoutEnlargement: true }).png().toBuffer());
  } catch {
    throw new AppError("FILE_TYPE", "Usa una imagen PNG válida de hasta 16 megapíxeles.", 400);
  }
}
