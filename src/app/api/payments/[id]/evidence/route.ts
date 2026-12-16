import { getDb } from "@/lib/db";
import { evidenceResponse } from "@/lib/evidence-response";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return evidenceResponse(async (ctx) => {
    const evidence = await getDb().paymentEvidence.findFirst({
      where: {
        paymentId: id,
        gymId: ctx.gym.id,
        payment: ctx.user.role === "ADMIN" ? {} : { recordedById: ctx.user.id },
      },
    });
    return evidence && { bytes: evidence.bytes, mimeType: evidence.mimeType };
  });
}
