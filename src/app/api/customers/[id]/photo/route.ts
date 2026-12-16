import { requireApiSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { AppError, publicError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  try {
    const ctx = await requireApiSession();
    const { id } = await params;
    const photo = await getDb().customerPhoto.findFirst({
      where: { customerId: id, gymId: ctx.gym.id },
      select: { bytes: true, mimeType: true },
    });
    if (!photo) throw new AppError("NOT_FOUND", "Foto no disponible.", 404);
    return new Response(new Uint8Array(photo.bytes), { headers: { ...headers, "Content-Type": photo.mimeType } });
  } catch (e) {
    const error = publicError(e);
    return Response.json({ error: error.error }, { status: error.status, headers });
  }
}
