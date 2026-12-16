"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { registerAccess } from "@/services/access";
import type { AccessResult } from "@/lib/access";
export async function accessAction(input: unknown): Promise<{ result?: AccessResult; error?: string }> {
  const ctx = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const result = await registerAccess(ctx, input);
    revalidatePath("/acceso");
    revalidatePath(`/clientes/${result.customer.id}`);
    return { result };
  } catch (error) {
    return {
      error:
        error instanceof ZodError
          ? "Revisa el código o el motivo de excepción (mínimo 10 caracteres)."
          : publicError(error).error,
    };
  }
}
