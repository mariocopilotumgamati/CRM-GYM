import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth/types";
import { getDb } from "@/lib/db";
import { reportRange } from "./reports";
import { reportScope } from "./report-scope";
import { assertAdmin } from "@/lib/auth/roles";

/** Gym-wide cash-basis result. CashMovement transfers are never operating expenses. */
export async function getFinancialSummary(ctx: AuthContext, from: string, to: string) {
  assertAdmin(ctx, "Solo ADMIN puede consultar la utilidad.");
  const range = reportRange(from, to);
  const scope = reportScope(ctx, range);
  return getDb().$transaction(
    async (tx) => {
      const [memberships, sales, refunds, expenses] = await Promise.all([
        tx.payment.aggregate({ where: scope.confirmedPayment, _sum: { amount: true } }),
        tx.salePayment.aggregate({ where: scope.confirmedSale, _sum: { amount: true } }),
        tx.compensation.aggregate({ where: scope.compensation, _sum: { amount: true } }),
        tx.expense.groupBy({
          by: ["category"],
          where: { gymId: ctx.gym.id, paidAt: range, voidedAt: null },
          _sum: { amount: true },
          orderBy: { category: "asc" },
        }),
      ]);
      const membershipIncome = memberships._sum.amount ?? new Prisma.Decimal(0);
      const saleIncome = sales._sum.amount ?? new Prisma.Decimal(0);
      const refunded = refunds._sum.amount ?? new Prisma.Decimal(0);
      const gross = membershipIncome.plus(saleIncome);
      const income = gross.minus(refunded);
      const spent = expenses.reduce((total, e) => total.plus(e._sum.amount ?? 0), new Prisma.Decimal(0));
      return {
        memberships: membershipIncome.toFixed(2),
        sales: saleIncome.toFixed(2),
        gross: gross.toFixed(2),
        refunds: refunded.toFixed(2),
        income: income.toFixed(2),
        expenses: spent.toFixed(2),
        profit: income.minus(spent).toFixed(2),
        categories: expenses.map((e) => ({
          category: e.category,
          amount: (e._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
        })),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
