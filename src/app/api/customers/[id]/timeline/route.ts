import { requireApiSession } from "@/lib/auth/session";
import { customerTimeline } from "@/services/customer-timeline";
import { publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    return Response.json({ events: await customerTimeline(ctx, (await params).id) }, { headers });
  } catch (error) {
    const safe = publicError(error);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
