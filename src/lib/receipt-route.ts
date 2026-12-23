import "server-only";
import { requireApiSession } from "@/lib/auth/session";
import { AppError, publicError } from "@/lib/errors";
import { receiptImage } from "@/lib/receipt-image";
import { getReceipt, receiptLogoDataUri, type ReceiptKind } from "@/services/receipts";

/** GET de /api/payments|sales/[id]/receipt: recibo confirmado como PNG con la marca del gimnasio. */
export async function receiptPngResponse(kind: ReceiptKind, id: string) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    const receipt = await getReceipt(ctx, kind, id);
    if (!receipt) throw new AppError("NOT_FOUND", "Recibo confirmado no disponible.", 404);
    const logo = await receiptLogoDataUri(ctx);
    return receiptImage(receipt, logo, `recibo-${receipt.number}.png`);
  } catch (error) {
    const safe = publicError(error);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
