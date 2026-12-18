"use server";
import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { affectedRoutes } from "@/lib/form-operations";
import { WHATSAPP_HINT } from "@/lib/membership-rules";
import { FLASH_COOKIE, operationMessage } from "@/lib/operation-messages";
import { findOperation } from "./operation-handlers";

type ActionState = { error?: string; code?: string };

/**
 * Punto único de los formularios del espacio de trabajo: verifica sesión y origen, delega en el manejador
 * de la operación (ver `operation-handlers/`), traduce errores a mensajes públicos y, solo tras guardar,
 * revalida las rutas afectadas y redirige.
 */
export async function operationAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireSession();
  let destination = "/clientes";
  try {
    assertSameOrigin((await headers()).get("origin"));
    const data = Object.fromEntries(form);
    const handler = findOperation(String(data.operation ?? ""));
    if (!handler) return { error: "Operación desconocida." };
    const result = await handler(ctx, data, form);
    if (result?.error) return { error: result.error };
    if (result?.destination) destination = result.destination;
  } catch (error) {
    if (error instanceof ZodError) {
      if (error.issues.some((issue) => issue.path[0] === "whatsapp")) return { error: WHATSAPP_HINT };
      return { error: "Revisa los campos obligatorios, cantidades, confirmación y precios con hasta dos decimales." };
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
      return { error: "Ya existe un registro con ese nombre o código." };
    const shown = publicError(error);
    return { error: shown.error, code: shown.code };
  }
  (await cookies()).set(
    FLASH_COOKIE,
    encodeURIComponent(`${randomUUID().slice(0, 8)}|${operationMessage(String(form.get("operation")))}`),
    {
      path: "/",
      maxAge: 20,
      sameSite: "lax",
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
    },
  );
  for (const path of affectedRoutes(String(form.get("operation")))) revalidatePath(path);
  revalidatePath(destination.split("?")[0]);
  redirect(destination);
}
