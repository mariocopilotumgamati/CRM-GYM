import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth/types";
import { reportFilters } from "@/lib/report-filters";

export function reportScope(ctx: AuthContext, range: { gte: Date; lt: Date }, input: unknown = {}) {
  const filters = reportFilters(input);
  const employee = ctx.user.role === "STAFF" ? ctx.user.id : filters.employee;
  const base = { gymId: ctx.gym.id, ...(filters.method ? { method: filters.method } : {}) };
  const employeeSearch: Prisma.UserWhereInput = filters.q ? { name: { contains: filters.q, mode: "insensitive" } } : {};
  const payment: Prisma.PaymentWhereInput = {
    ...base,
    ...(employee ? { recordedById: employee } : {}),
    ...(filters.q
      ? {
          OR: [
            { id: { contains: filters.q, mode: "insensitive" } },
            { recordedBy: employeeSearch },
            { cashShiftId: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const salePayment: Prisma.SalePaymentWhereInput = {
    ...base,
    ...(employee ? { sale: { actorId: employee } } : {}),
    ...(filters.q
      ? {
          OR: [
            { id: { contains: filters.q, mode: "insensitive" } },
            { sale: { actor: employeeSearch } },
            { cashShiftId: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const compensation: Prisma.CompensationWhereInput = {
    ...base,
    createdAt: range,
    AND: [
      ...(employee
        ? [{ OR: [{ payment: { recordedById: employee } }, { salePayment: { sale: { actorId: employee } } }] }]
        : []),
      ...(filters.q
        ? [
            {
              OR: [
                { id: { contains: filters.q, mode: "insensitive" as const } },
                { paymentId: { contains: filters.q, mode: "insensitive" as const } },
                { salePaymentId: { contains: filters.q, mode: "insensitive" as const } },
                { cashShiftId: { contains: filters.q, mode: "insensitive" as const } },
                { payment: { recordedBy: employeeSearch } },
                { salePayment: { sale: { actor: employeeSearch } } },
              ],
            },
          ]
        : []),
    ],
  };
  return {
    filters,
    employee,
    payment,
    salePayment,
    compensation,
    confirmedPayment: { ...payment, status: "CONFIRMED", decidedAt: range } satisfies Prisma.PaymentWhereInput,
    confirmedSale: {
      ...salePayment,
      status: "CONFIRMED",
      AND: [
        {
          OR: [
            { method: "CASH", createdAt: range },
            { method: "TRANSFER", decidedAt: range },
          ],
        },
      ],
    } satisfies Prisma.SalePaymentWhereInput,
  };
}
