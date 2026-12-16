"use server";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z, ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { messageLink, prepareMessage, updateMessage } from "@/services/messages";

const prepareSchema = z.object({
  customerId: z.string().min(1),
  body: z.string().trim().min(1).max(1000),
  requestKey: z.string().uuid().optional(),
});
/** Prepara (sin enviar) el mensaje y devuelve el enlace wa.me del número del cliente. Enviar sigue siendo un acto manual. */
export async function prepareQrMessageAction(input: unknown): Promise<{ id?: string; link?: string; error?: string }> {
  const ctx = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const data = prepareSchema.parse(input);
    const id = await prepareMessage(ctx, { ...data, requestKey: data.requestKey ?? randomUUID() });
    const link = await messageLink(ctx, id);
    revalidatePath("/mensajes");
    return { id, link };
  } catch (error) {
    return {
      error: error instanceof ZodError ? "Escribe un mensaje de hasta 1000 caracteres." : publicError(error).error,
    };
  }
}
/** El empleado declara que lo envió; WhatsApp no lo confirma. */
export async function reportQrMessageAction(input: {
  id: string;
  customerId: string;
}): Promise<{ ok?: true; error?: string }> {
  const ctx = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const data = z.object({ id: z.string().min(1), customerId: z.string().min(1) }).parse(input);
    await updateMessage(ctx, { id: data.id, status: "MANUAL_REPORTED", acknowledged: true });
    revalidatePath("/mensajes");
    revalidatePath(`/clientes/${data.customerId}`);
    return { ok: true };
  } catch (error) {
    return { error: error instanceof ZodError ? "No se pudo registrar el envío." : publicError(error).error };
  }
}
