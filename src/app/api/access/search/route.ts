import { ZodError } from "zod";
import { requireApiSession } from "@/lib/auth/session";
import { searchAccessCandidates } from "@/services/access-search";
import { publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    const results = await searchAccessCandidates(ctx, new URL(request.url).searchParams.get("q"));
    return Response.json({ results }, { headers });
  } catch (error) {
    const safe =
      error instanceof ZodError ? { error: "Escribe al menos 2 caracteres.", status: 400 } : publicError(error);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
