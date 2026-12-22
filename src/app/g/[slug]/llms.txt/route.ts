import { buildLlmsTxt } from "@/lib/public-page-seo";
import { applicationOrigin } from "@/lib/security/origin";
import { getPublicGym } from "@/services/public-page";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const gym = await getPublicGym((await params).slug);
  if (!gym)
    return new Response("No disponible.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(buildLlmsTxt(gym, applicationOrigin()), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
