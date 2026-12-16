import { requireApiSession } from "@/lib/auth/session";
import { getGymLogo } from "@/services/gym-brand";
import { publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function GET() {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    Vary: "Cookie",
  };
  try {
    const logo = await getGymLogo(await requireApiSession());
    return new Response(new Uint8Array(logo.bytes), { headers: { ...headers, "Content-Type": logo.mimeType } });
  } catch (e) {
    const error = publicError(e);
    return Response.json({ error: error.error }, { status: error.status, headers });
  }
}
