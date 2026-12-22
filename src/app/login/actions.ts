"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authenticate, revokeSession } from "@/lib/auth/service";
import { SESSION_COOKIE, isSessionToken } from "@/lib/auth/tokens";
import { publicError } from "@/lib/errors";
import { applicationOrigin, assertSameOrigin } from "@/lib/security/origin";
import { clientIp } from "@/lib/security/client-ip";
import { safeReturnPath } from "@/lib/return-path";

export type LoginState = { error?: string };

export async function loginAction(_previousState: LoginState, formData: FormData): Promise<LoginState> {
  try {
    const requestHeaders = await headers();
    assertSameOrigin(requestHeaders.get("origin"));
    const result = await authenticate(
      {
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? ""),
      },
      clientIp(requestHeaders),
    );
    (await cookies()).set(SESSION_COOKIE, result.token, {
      httpOnly: true,
      secure: applicationOrigin().startsWith("https://"),
      sameSite: "lax",
      path: "/",
      expires: result.expiresAt,
    });
  } catch (error) {
    return { error: publicError(error).error };
  }
  // Se vuelve a validar en el servidor: el campo oculto puede alterarse.
  redirect(safeReturnPath(formData.get("volver")) ?? "/dashboard");
}

export async function logoutAction(): Promise<void> {
  assertSameOrigin((await headers()).get("origin"));
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  try {
    if (token && isSessionToken(token)) await revokeSession(token);
  } catch {
    // Do not claim logout succeeded while a persisted session could still be valid.
    redirect("/dashboard?error=logout");
  }
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
