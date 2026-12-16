import { requireApiSession } from "@/lib/auth/session";
import { messageLink } from "@/services/messages";
import { publicError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  try {
    const ctx = await requireApiSession();
    const { id } = await params;
    return new Response(null, { status: 302, headers: { ...headers, Location: await messageLink(ctx, id) } });
  } catch (e) {
    const safe = publicError(e);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
