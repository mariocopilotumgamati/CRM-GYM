import "server-only";
import type { AuthContext } from "@/lib/auth/session";
import { normalizeUploadImage } from "@/lib/security/upload-image";

/** Campos del formulario tal como llegan de `Object.fromEntries(form)`. */
export type FormFields = Record<string, FormDataEntryValue>;

/** Resultado de una operación: destino tras guardar o un error de formulario ya redactado. */
export type OperationResult = { destination?: string; error?: string };

/** Cada operación valida y persiste mediante su servicio; el despachador maneja origen, errores y revalidación. */
export type OperationHandler = (ctx: AuthContext, data: FormFields, form: FormData) => Promise<OperationResult | void>;

export const idOf = (data: FormFields) => String(data.id ?? "");
export const checked = (data: FormFields, field: string) => data[field] === "on";

/** true si el archivo adjunto supera el límite; un campo vacío o sin archivo no cuenta. */
export function tooLarge(form: FormData, field: string, maxBytes: number) {
  const file = form.get(field);
  return file instanceof File && file.size > maxBytes;
}

/** Bytes y tipo del archivo adjunto, o undefined si no se eligió ninguno. `image` convierte WebP a JPEG para guardarlo. */
export async function readUpload(form: FormData, field: string, options: { image?: boolean } = {}) {
  const file = form.get(field);
  if (!(file instanceof File) || !file.size) return undefined;
  const upload = { bytes: new Uint8Array(await file.arrayBuffer()), mimeType: file.type };
  return options.image ? normalizeUploadImage(upload) : upload;
}

export const TWO_MB = 2 * 1024 * 1024;
