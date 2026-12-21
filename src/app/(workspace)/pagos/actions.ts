"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { normalizeUploadImage } from "@/lib/security/upload-image";
import { recordPayment, decidePayment } from "@/services/payments";
export async function paymentAction(_state: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const ctx = await requireSession();
  let id: string;
  try {
    assertSameOrigin((await headers()).get("origin"));
    const data = Object.fromEntries(form);
    if (data.operation === "decision") id = await decidePayment(ctx, data);
    else {
      const file = form.get("evidence");
      let evidence;
      if (file instanceof File && file.size) {
        if (file.size > 2 * 1024 * 1024) return { error: "El comprobante excede 2 MB." };
        evidence = await normalizeUploadImage({ bytes: new Uint8Array(await file.arrayBuffer()), mimeType: file.type });
      }
      id = await recordPayment(ctx, data, evidence);
    }
  } catch (error) {
    return {
      error:
        error instanceof ZodError
          ? "Revisa los datos. La referencia es obligatoria y el rechazo requiere un motivo de al menos 10 caracteres."
          : publicError(error).error,
    };
  }
  for (const path of ["/pagos", "/notificaciones", "/membresias", "/clientes", "/acceso", "/dashboard"])
    revalidatePath(path);
  redirect(`/pagos/${id}`);
}
