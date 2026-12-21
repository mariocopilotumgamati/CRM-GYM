import "server-only";
import sharp from "sharp";
import { AppError } from "@/lib/errors";

/**
 * Los comprobantes y fotos de socios se guardan como PNG o JPEG (la base lo exige). Si llega WebP se decodifica de
 * verdad, se descartan los metadatos y se guarda como JPEG; cualquier otra cosa conserva su tipo y la validan después
 * los bytes (`validateEvidence`).
 */
export async function normalizeUploadImage(file: { bytes: Uint8Array; mimeType: string }) {
  if (file.mimeType !== "image/webp") return file;
  try {
    const image = sharp(file.bytes, { failOn: "warning", limitInputPixels: 16_777_216 });
    const metadata = await image.metadata();
    if (metadata.format !== "webp" || (metadata.pages ?? 1) !== 1) throw new Error("Invalid WebP");
    const bytes = new Uint8Array(await image.flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer());
    return { bytes, mimeType: "image/jpeg" };
  } catch {
    throw new AppError("FILE_TYPE", "Adjunta una imagen PNG, JPG o WebP válida, sin animación.", 400);
  }
}
