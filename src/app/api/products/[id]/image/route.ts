import { requireApiSession } from "@/lib/auth/session";
import { getProductImage } from "@/services/inventory";
import { publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    Vary: "Cookie",
  };
  try {
    const bytes = await getProductImage(await requireApiSession(), (await params).id);
    return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/png" } });
  } catch (e) {
    const error = publicError(e);
    return Response.json({ error: error.error }, { status: error.status, headers });
  }
}
