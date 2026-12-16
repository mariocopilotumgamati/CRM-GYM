import { ZodError } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { globalSearch } from "@/services/global-search";
import { publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    return Response.json({ results: await globalSearch(ctx, new URL(request.url).searchParams.get("q")) }, { headers });
  } catch (error) {
    const safe =
      error instanceof ZodError ? { error: "Escribe entre 2 y 60 caracteres.", status: 400 } : publicError(error);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
