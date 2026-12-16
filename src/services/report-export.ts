import "server-only";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { csvCell, reportFilters } from "@/lib/report-filters";
import { getCashClosingReport } from "./cash-corrections";
import { reportRange } from "./reports";
import { reportScope } from "./report-scope";
import { getFinancialSummary } from "./financial-summary";
import { assertAdmin } from "@/lib/auth/roles";

const BATCH = 500;
const employeeSelect = { id: true, name: true } as const;
const csv = (cells: string[]) => cells.map(csvCell).join(",") + "\r\n";

export async function* financialCsv(ctx: AuthContext, from: string, to: string) {
  const data = await getFinancialSummary(ctx, from, to);
  yield "\uFEFF" + csv(["Desde Guatemala", "Hasta Guatemala", "Concepto", "GTQ"]);
  for (const [label, amount] of [
    ["Membresías", data.memberships],
    ["Ventas", data.sales],
    ["Ingresos brutos", data.gross],
    ["Reintegros", data.refunds],
    ["Ingresos netos", data.income],
    ["Gastos vigentes", data.expenses],
    ["Utilidad por cobros", data.profit],
    ...data.categories.map((c) => [`Gasto: ${c.category}`, c.amount]),
  ]) {
    yield csv([from, to, label, amount]);
  }
}

/** Bounded batches; no evidence, membership or inventory graphs in the export. */
export async function* commercialCsv(ctx: AuthContext, from: string, to: string, input: unknown = {}) {
  assertAdmin(ctx, "Solo ADMIN puede exportar reportes.");
  const scope = reportScope(ctx, reportRange(from, to), input);
  const cutoff = new Date();
  yield (
    "\uFEFF" +
    csv(["ID", "Cobro original", "Fecha Guatemala", "Concepto", "Empleado", "Método", "Importe GTQ", "Turno"])
  );
  const db = getDb();
  for (const source of ["payment", "sale", "refund"] as const) {
    let last = "";
    while (true) {
      const cursor = { id: { gt: last }, createdAt: { lte: cutoff } };
      const rows =
        source === "payment"
          ? (
              await db.payment.findMany({
                where: { AND: [scope.confirmedPayment, cursor, { decidedAt: { lte: cutoff } }] },
                orderBy: { id: "asc" },
                take: BATCH,
                select: {
                  id: true,
                  amount: true,
                  method: true,
                  decidedAt: true,
                  cashShiftId: true,
                  recordedBy: { select: employeeSelect },
                },
              })
            ).map((p) => ({
              id: p.id,
              original: p.id,
              at: p.decidedAt!,
              source: "Membresía",
              employee: p.recordedBy.name,
              method: p.method,
              amount: p.amount.toFixed(2),
              shift: p.cashShiftId,
            }))
          : source === "sale"
            ? (
                await db.salePayment.findMany({
                  where: {
                    AND: [scope.confirmedSale, cursor, { OR: [{ decidedAt: null }, { decidedAt: { lte: cutoff } }] }],
                  },
                  orderBy: { id: "asc" },
                  take: BATCH,
                  select: {
                    id: true,
                    amount: true,
                    method: true,
                    createdAt: true,
                    decidedAt: true,
                    cashShiftId: true,
                    sale: { select: { actor: { select: employeeSelect } } },
                  },
                })
              ).map((p) => ({
                id: p.id,
                original: p.id,
                at: p.decidedAt ?? p.createdAt,
                source: "Producto",
                employee: p.sale.actor.name,
                method: p.method,
                amount: p.amount.toFixed(2),
                shift: p.cashShiftId,
              }))
            : (
                await db.compensation.findMany({
                  where: { AND: [scope.compensation, cursor] },
                  orderBy: { id: "asc" },
                  take: BATCH,
                  select: {
                    id: true,
                    paymentId: true,
                    salePaymentId: true,
                    amount: true,
                    method: true,
                    createdAt: true,
                    cashShiftId: true,
                    kind: true,
                    payment: { select: { recordedBy: { select: employeeSelect } } },
                    salePayment: { select: { sale: { select: { actor: { select: employeeSelect } } } } },
                  },
                })
              ).map((c) => ({
                id: c.id,
                original: c.paymentId ?? c.salePaymentId!,
                at: c.createdAt,
                source: `${c.kind === "VOID" ? "Anulación" : "Devolución"} ${c.paymentId ? "membresía" : "producto"}`,
                employee: (c.payment?.recordedBy ?? c.salePayment!.sale.actor).name,
                method: c.method,
                amount: c.amount.negated().toFixed(2),
                shift: c.cashShiftId,
              }));
      if (!rows.length) break;
      yield rows
        .map((r) =>
          csv([
            r.id,
            r.original,
            r.at.toLocaleString("es-GT", { timeZone: "America/Guatemala" }),
            r.source,
            r.employee,
            r.method,
            r.amount,
            r.shift ?? "Sin turno",
          ]),
        )
        .join("");
      last = rows.at(-1)!.id;
      if (rows.length < BATCH) break;
    }
  }
}

export function csvStream(iterator: AsyncGenerator<string>, first: IteratorResult<string>) {
  const encoder = new TextEncoder();
  let current = first;
  let cancelled = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (current.done) {
          controller.close();
          return;
        }
        controller.enqueue(encoder.encode(current.value));
        current = await iterator.next();
      } catch {
        if (!cancelled) controller.error(new Error("No se pudo completar la exportación. Vuelve a descargarla."));
      }
    },
    async cancel() {
      cancelled = true;
      await iterator.return(undefined);
    },
  });
}

export async function* closingCsv(ctx: AuthContext, from: string, to: string, input: unknown = {}) {
  const filters = reportFilters(input);
  let page = 1;
  // Fetch before sending headers so role/range validation remains an HTTP error.
  let rows = await getCashClosingReport(ctx, from, to, { ...filters, page, size: BATCH });
  yield (
    "\uFEFF" +
    csv([
      "Turno",
      "Empleado",
      "Cierre original Guatemala",
      "Esperado GTQ",
      "Contado original GTQ",
      "Diferencia original GTQ",
      "Observacion original",
      "Contado vigente GTQ",
      "Diferencia vigente GTQ",
      "Revision",
      "Correccion ID",
      "Fecha correccion Guatemala",
      "ADMIN",
      "Motivo",
    ])
  );
  while (rows.length) {
    yield rows
      .map((s) =>
        csv([
          s.id,
          s.employee,
          s.closedAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" }),
          s.expected,
          s.originalCounted,
          s.originalDifference,
          s.originalNote,
          s.counted,
          s.difference,
          String(s.revision),
          s.correctionId ?? "",
          s.correctedAt?.toLocaleString("es-GT", { timeZone: "America/Guatemala" }) ?? "",
          s.correctedBy ?? "",
          s.reason ?? "",
        ]),
      )
      .join("");
    if (rows.length < BATCH) break;
    rows = await getCashClosingReport(ctx, from, to, { ...filters, page: ++page, size: BATCH });
  }
}
