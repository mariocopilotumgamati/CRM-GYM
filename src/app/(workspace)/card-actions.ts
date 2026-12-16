"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { changeCardCredential } from "@/services/access";

export async function cardCredentialAction(
  input: unknown,
): Promise<{ customerId?: string; version?: number; credential?: string; error?: string }> {
  const ctx = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const result = await changeCardCredential(ctx, input);
    revalidatePath(`/clientes/${result.customerId}`);
    return result;
  } catch (error) {
    return {
      error: error instanceof ZodError ? "No se pudo validar la operación de tarjeta." : publicError(error).error,
    };
  }
}
