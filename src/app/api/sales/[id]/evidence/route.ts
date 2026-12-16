import { getDb } from "@/lib/db";
import { evidenceResponse } from "@/lib/evidence-response";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return evidenceResponse(async (ctx) => {
    const payment = await getDb().salePayment.findFirst({
      where: { saleId: id, gymId: ctx.gym.id, sale: ctx.user.role === "ADMIN" ? {} : { actorId: ctx.user.id } },
    });
    return payment?.evidenceBytes ? { bytes: payment.evidenceBytes, mimeType: payment.evidenceMimeType ?? "" } : null;
  });
}
