import { requireApiSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { updateOwnSecurity, recoverAccount } from "@/services/account-security";
import { ZodError } from "zod";
import { clientIp } from "@/lib/security/client-ip";
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    assertSameOrigin(request.headers.get("origin"));
    if (Number(request.headers.get("content-length") ?? 0) > 4096)
      return Response.json({ error: "Solicitud demasiado grande." }, { status: 413, headers });
    const text = await request.text();
    if (text.length > 4096) return Response.json({ error: "Solicitud demasiado grande." }, { status: 413, headers });
    const input = JSON.parse(text);
    if (input.mode === "recover") {
      await recoverAccount(input, clientIp(request.headers));
      return Response.json({ recovered: true }, { headers });
    }
    return Response.json(await updateOwnSecurity(await requireApiSession(), input), { headers });
  } catch (e) {
    if (e instanceof ZodError || e instanceof SyntaxError)
      return Response.json(
        { error: "Revisa los campos. La nueva contraseña requiere entre 12 y 128 caracteres." },
        { status: 400, headers },
      );
    const err = publicError(e);
    return Response.json({ error: err.error }, { status: err.status, headers });
  }
}
