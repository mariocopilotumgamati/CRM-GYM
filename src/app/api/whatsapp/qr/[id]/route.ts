import { getDb } from "@/lib/db";
import { customerQrPng } from "@/lib/qr-image";
import { whatsappConfig } from "@/services/whatsapp-config";
import { validQrLink } from "@/services/whatsapp-transport";

/** Sin sesión: solo responde con firma vigente de un envío en curso hacia un socio que aún lo autoriza. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const { id } = await params,
      query = new URL(request.url).searchParams,
      db = getDb();
    const job = await db.officialMessage.findUnique({ where: { id } });
    if (!job || job.source !== "QR_WELCOME" || !["SENDING", "SUBMITTED", "UNKNOWN"].includes(job.status))
      return notFound();
    const gym = await db.gym.findFirst({
      where: { id: job.gymId, isActive: true, OR: [{ licenseUntil: null }, { licenseUntil: { gt: new Date() } }] },
      select: { slug: true },
    });
    if (!gym) return notFound();
    const config = whatsappConfig(gym.slug);
    if (
      config.provider !== "zernio" ||
      !validQrLink(id, query.get("expires") ?? "", query.get("signature") ?? "", config.token)
    )
      return notFound();
    const customer = await db.customer.findFirst({
      where: {
        id: job.customerId,
        gymId: job.gymId,
        isActive: true,
        communicationConsent: true,
        qrVersion: job.qrVersion!,
      },
      select: { qrToken: true },
    });
    if (!customer?.qrToken) return notFound();
    return new Response(new Uint8Array(await customerQrPng(customer.qrToken)), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
}
