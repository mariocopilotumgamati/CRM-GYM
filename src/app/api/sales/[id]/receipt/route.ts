import { receiptPngResponse } from "@/lib/receipt-route";

export const dynamic = "force-dynamic";
/** Recibo de la venta como imagen PNG. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return receiptPngResponse("SALE", (await params).id);
}
