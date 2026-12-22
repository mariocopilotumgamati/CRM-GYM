import { requireApiSession } from "@/lib/auth/session";
import { getProductImage } from "@/services/inventory";
import { publicError } from "@/lib/errors";
import { versionedImageCache } from "@/lib/image-cache";

export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    Vary: "Cookie",
  };
  try {
    const image = await getProductImage(await requireApiSession(), (await params).id);
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        ...headers,
        "Content-Type": "image/png",
        "Cache-Control": versionedImageCache(request.url, image.version),
      },
    });
  } catch (e) {
    const error = publicError(e);
    return Response.json({ error: error.error }, { status: error.status, headers });
  }
}
