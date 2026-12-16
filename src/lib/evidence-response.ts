import "server-only";
import { requireApiSession } from "@/lib/auth/session";
import type { AuthContext } from "@/lib/auth/types";
import { AppError, publicError } from "@/lib/errors";

type Evidence = { bytes: Uint8Array; mimeType: string } | null;

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};

/**
 * Descarga privada de un comprobante: sesión, gimnasio y permiso los aplica `load`;
 * siempre como adjunto, sin caché y sin que el navegador lo interprete.
 */
export async function evidenceResponse(load: (ctx: AuthContext) => Promise<Evidence>) {
  try {
    const evidence = await load(await requireApiSession());
    if (!evidence) throw new AppError("NOT_FOUND", "Comprobante no disponible.", 404);
    return new Response(new Uint8Array(evidence.bytes), {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="comprobante.${evidence.mimeType === "image/png" ? "png" : "jpg"}"`,
      },
    });
  } catch (error) {
    const safe = publicError(error);
    return Response.json({ error: safe.error }, { status: safe.status, headers: privateHeaders });
  }
}
