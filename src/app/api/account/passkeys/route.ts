import { legacyModulesEnabled, MODULE_DISABLED } from "@/lib/features";
import { cookies } from "next/headers";
import { getSession, requireApiSession } from "@/lib/auth/session";
import { assertSameOrigin, applicationOrigin } from "@/lib/security/origin";
import { SESSION_COOKIE } from "@/lib/auth/tokens";
import { startPasskey, finishPasskey, revokePasskey } from "@/services/passkeys";
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!legacyModulesEnabled()) return Response.json({ error: MODULE_DISABLED }, { status: 404, headers });
  try {
    assertSameOrigin(request.headers.get("origin"));
    const text = await request.text();
    if (text.length > 65536) throw Error();
    const d = JSON.parse(text);
    const jar = await cookies();
    const cookie = {
      httpOnly: true,
      secure: applicationOrigin().startsWith("https:"),
      sameSite: "strict" as const,
      path: "/api/account/passkeys",
      maxAge: 300,
    };
    if (d.action === "start") {
      const ctx = d.kind === "REGISTER" ? await requireApiSession() : undefined;
      const result = await startPasskey(d, ctx);
      jar.set("passkey_ceremony", result.binding, cookie);
      return Response.json(result.options, { headers });
    }
    if (d.action === "finish") {
      const binding = jar.get("passkey_ceremony")?.value ?? "";
      jar.set("passkey_ceremony", "", { ...cookie, maxAge: 0 });
      const result = await finishPasskey(binding, d.response, (await getSession()) ?? undefined);
      if (result)
        jar.set(SESSION_COOKIE, result.token, {
          httpOnly: true,
          secure: cookie.secure,
          sameSite: "lax",
          path: "/",
          expires: result.expiresAt,
        });
      return Response.json({ ok: true }, { headers });
    }
    if (d.action === "revoke") {
      await revokePasskey(await requireApiSession(), d.id);
      return Response.json({ ok: true }, { headers });
    }
    throw Error();
  } catch {
    return Response.json(
      { error: "No se pudo completar la passkey. Inicia otro intento o usa tu contraseña." },
      { status: 400, headers },
    );
  }
}
