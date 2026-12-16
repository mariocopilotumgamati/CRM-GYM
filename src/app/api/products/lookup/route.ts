import { ZodError } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { lookupProduct } from "@/services/inventory";
import { publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    const params = new URL(request.url).searchParams;
    return Response.json(
      await lookupProduct(ctx, { code: params.get("code"), purpose: params.get("purpose") ?? "sale" }),
      { headers },
    );
  } catch (e) {
    const error =
      e instanceof ZodError
        ? { error: "Introduce un código o SKU de hasta 60 caracteres.", status: 400 }
        : publicError(e);
    return Response.json({ error: error.error }, { status: error.status, headers });
  }
}
