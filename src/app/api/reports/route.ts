import { requireApiSession } from "@/lib/auth/session";
import { commercialCsv, closingCsv, financialCsv, csvStream } from "@/services/report-export";
import { reportFilters } from "@/lib/report-filters";
import { AppError, publicError } from "@/lib/errors";
import { todayGuatemala } from "@/lib/membership-rules";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const ctx = await requireApiSession();
    if (ctx.user.role !== "ADMIN") throw new AppError("FORBIDDEN", "Solo ADMIN puede exportar reportes.", 403);
    const q = new URL(request.url).searchParams;
    const filters = reportFilters(Object.fromEntries(q));
    if (q.has("view") && !["cash", "commercial", "financial"].includes(q.get("view")!))
      throw new AppError("VIEW", "Reporte inválido.", 400);
    if (q.get("view") === "financial") {
      const iterator = financialCsv(ctx, q.get("from") ?? todayGuatemala(), q.get("to") ?? todayGuatemala());
      const first = await iterator.next();
      return new Response(csvStream(iterator, first), {
        headers: {
          ...headers,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": "attachment; filename=utilidad.csv",
        },
      });
    }
    if (q.get("view") === "cash") {
      const iterator = closingCsv(ctx, q.get("from") ?? todayGuatemala(), q.get("to") ?? todayGuatemala(), filters);
      const first = await iterator.next();
      return new Response(csvStream(iterator, first), {
        headers: {
          ...headers,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": "attachment; filename=cierres.csv",
        },
      });
    }
    const iterator = commercialCsv(ctx, q.get("from") ?? todayGuatemala(), q.get("to") ?? todayGuatemala(), filters);
    const first = await iterator.next();
    return new Response(csvStream(iterator, first), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=ingresos.csv",
      },
    });
  } catch (e) {
    const safe = publicError(e);
    return Response.json({ error: safe.error }, { status: safe.status, headers });
  }
}
