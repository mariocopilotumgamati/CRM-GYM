import "server-only";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { formItems } from "@/lib/form-operations";
import { openCash, closeCash, addCashMovement } from "@/services/cash";
import { correctCashClosing } from "@/services/cash-corrections";
import { compensatePayment } from "@/services/compensations";
import { createExpense, voidExpense } from "@/services/expenses";
import { checked, type OperationHandler } from "./shared";

/** Caja, correcciones de cierre, gastos y compensaciones (anulaciones y devoluciones). */
export const moneyOperations: Record<string, OperationHandler> = {
  "cash-open": async (ctx, data) => {
    await openCash(ctx, data);
    return { destination: "/caja" };
  },
  "cash-close": async (ctx, data) => {
    await closeCash(ctx, data);
    return { destination: "/caja" };
  },
  "cash-movement": async (ctx, data) => {
    await addCashMovement(ctx, data);
    return { destination: "/caja" };
  },
  "cash-correction": async (ctx, data) => {
    await correctCashClosing(ctx, data);
    return { destination: "/caja" };
  },
  expense: async (ctx, data) => {
    await createExpense(ctx, data);
    return { destination: "/gastos" };
  },
  "expense-void": async (ctx, data) => {
    await voidExpense(ctx, data);
    return { destination: "/gastos" };
  },
  // Vuelve al cobro original: pago de membresía o venta de productos.
  compensation: async (ctx, data) => {
    const compensationId = await compensatePayment(ctx, {
      ...data,
      acknowledged: checked(data, "acknowledged"),
      restock: checked(data, "restock"),
      items: formItems(data.items),
    });
    const entry = await getDb().compensation.findFirstOrThrow({
      where: { id: compensationId, gymId: ctx.gym.id },
      select: { paymentId: true, salePayment: { select: { saleId: true } } },
    });
    revalidatePath("/clientes", "layout");
    return { destination: entry.paymentId ? `/pagos/${entry.paymentId}` : `/ventas/${entry.salePayment!.saleId}` };
  },
};
