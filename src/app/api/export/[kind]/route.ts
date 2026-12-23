import { requireApiSession } from "@/lib/auth/session";
import { csvStream } from "@/services/report-export";
import { listCsv } from "@/services/list-export";
import { AppError, publicError } from "@/lib/errors";

export const dynamic = "force-dynamic";
const names: Record<string, string> = {
  customers: "socios",
  products: "productos",
  expenses: "gastos",
  payments: "pagos",
};

/** p. ej. master-gym-socios-2026-12-23.csv: identifica gimnasio, lista y fecha de Guatemala al guardarlo. */
function exportFilename(slug: string, list: string) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Guatemala" });
  return `${slug.replace(/[^a-z0-9-]/g, "")}-${list}-${today}.csv`;
}

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    if (ctx.user.role !== "ADMIN") throw new AppError("FORBIDDEN", "Solo ADMIN puede exportar listas.", 403);
    const { kind } = await params;
    if (!names[kind]) throw new AppError("KIND", "Exportación inválida.", 400);
    const iterator = listCsv(ctx, kind, new URL(request.url).searchParams);
    const first = await iterator.next();
    return new Response(csvStream(iterator, first), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFilename(ctx.gym.slug, names[kind])}"`,
      },
    });
  } catch (error) {
    const safe = publicError(error);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
