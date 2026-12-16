import "server-only";
import sharp from "sharp";
import { AppError } from "@/lib/errors";
import { MAX_LOGO_BYTES, type LogoFile } from "@/lib/gym-brand";

export async function validateLogo(file: LogoFile) {
  if (!file.bytes.length || file.bytes.length > MAX_LOGO_BYTES)
    throw new AppError("FILE_SIZE", "El logo debe pesar entre 1 byte y 512 KB.", 400);
  try {
    const image = sharp(file.bytes, { failOn: "warning", limitInputPixels: 16_777_216 });
    const metadata = await image.metadata();
    const formats: Record<string, string> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };
    const mime = formats[metadata.format ?? ""];
    if (!mime || mime !== file.mimeType || (metadata.pages ?? 1) !== 1) throw new Error("Invalid logo");
    // Decode pixels as well as headers: truncated or corrupt payloads must fail.
    await image.raw().toBuffer();
  } catch {
    throw new AppError(
      "FILE_TYPE",
      "Usa una imagen PNG, JPG o WebP válida, sin animación y de hasta 16 megapíxeles.",
      400,
    );
  }
}
