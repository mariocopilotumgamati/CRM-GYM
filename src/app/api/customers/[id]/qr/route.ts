import { customerQrPng } from "@/lib/qr-image";
import { requireApiSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { AppError, publicError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    const { id } = await params;
    const customer = await getDb().customer.findFirst({
      where: { id, gymId: ctx.gym.id, isActive: true },
      select: { qrToken: true, code: true },
    });
    if (!customer?.qrToken) throw new AppError("NO_QR", "QR no disponible.", 404);
    const png = await customerQrPng(customer.qrToken);
    return new Response(new Uint8Array(png), {
      headers: {
        ...headers,
        "Content-Type": "image/png",
        "Content-Disposition": `${new URL(request.url).searchParams.has("download") ? "attachment" : "inline"}; filename="${customer.code}.png"`,
      },
    });
  } catch (error) {
    const safe = publicError(error);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
