import { receiptPngResponse } from "@/lib/receipt-route";

export const dynamic = "force-dynamic";
/** Recibo del cobro como imagen PNG (antes era texto plano). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return receiptPngResponse("PAYMENT", (await params).id);
}
