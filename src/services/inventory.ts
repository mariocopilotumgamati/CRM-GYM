import "server-only";
import { randomUUID } from "node:crypto";
import { validateEvidence } from "@/services/payments";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";

const money = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/);
const conflict = () => new AppError("CONFLICT", "El registro cambió o no está disponible. Recarga y revisa el stock.", 409);
function admin(ctx: AuthContext) {
  if (ctx.user.role !== "ADMIN") throw new AppError("FORBIDDEN", "Solo ADMIN administra inventario.", 403);
}
export async function saveProduct(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z.object({ id: z.string().optional(), version: z.coerce.number().int().positive().default(1), sku: z.string().trim().min(1).max(60).transform(v => v.toUpperCase()), name: z.string().trim().min(1).max(120), category: z.string().trim().min(1).max(80), cost: money, price: money, minimumStock: z.coerce.number().int().min(0).max(1000000), isActive: z.boolean() }).parse(input);
  return getDb().$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.gym.id},0))`;
    const { id, version, ...data } = d;
    let productId = id;
    if (id) {
      const updated = await tx.product.updateMany({ where: { id, gymId: ctx.gym.id, version }, data: { ...data, version: { increment: 1 } } });
      if (!updated.count) throw conflict();
    } else productId = (await tx.product.create({ data: { ...data, gymId: ctx.gym.id } })).id;
    await tx.auditLog.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, action: "PRODUCT_SAVED", entity: "Product", entityId: productId } });
    return productId!;
  });
}
export async function adjustStock(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z.object({ productId: z.string().min(1), delta: z.coerce.number().int().min(-1000000).max(1000000).refine(v => v !== 0), reason: z.string().trim().min(10).max(500), requestKey: z.string().uuid() }).parse(input);
  return getDb().$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.gym.id},0))`;
    const old = await tx.inventoryMovement.findUnique({ where: { requestKey: d.requestKey } });
    if (old) {
      if (old.gymId !== ctx.gym.id || old.actorId !== ctx.user.id || old.productId !== d.productId || old.delta !== d.delta || old.reason !== d.reason) throw conflict();
      return old.id;
    }
    const product = await tx.product.findFirst({ where: { id: d.productId, gymId: ctx.gym.id } });
    if (!product || product.stock + d.delta < product.reservedStock || product.stock + d.delta > 1000000) throw conflict();
    await tx.product.update({ where: { id: product.id }, data: { stock: { increment: d.delta }, version: { increment: 1 } } });
    const movement = await tx.inventoryMovement.create({ data: { ...d, gymId: ctx.gym.id, actorId: ctx.user.id } });
    await tx.auditLog.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, action: "STOCK_ADJUSTED", entity: "InventoryMovement", entityId: movement.id, metadata: { delta: d.delta, reason: d.reason } } });
    return movement.id;
  });
}
export async function createSale(ctx: AuthContext, input: unknown, evidence?: { bytes: Uint8Array; mimeType: string }) {
  const d = z.object({ method: z.enum(["CASH", "TRANSFER"]).default("CASH"), reference: z.string().trim().max(120).default(""), requestKey: z.string().uuid(), received: z.boolean().default(false), items: z.array(z.object({ productId: z.string().min(1), quantity: z.coerce.number().int().min(1).max(10000), version: z.coerce.number().int().positive() })).min(1).max(50) }).parse(input);
  const cash = d.method === "CASH";
  if (cash && !d.received) throw new AppError("CASH_REQUIRED", "Confirma el efectivo recibido.", 400);
  if (!cash) {
    if (d.reference.length < 3 || !evidence) throw new AppError("EVIDENCE_REQUIRED", "Adjunta comprobante y referencia de transferencia.", 400);
    validateEvidence(evidence.bytes, evidence.mimeType);
  }
  if (new Set(d.items.map(i => i.productId)).size !== d.items.length) throw conflict();
  return getDb().$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.gym.id},0))`;
    const old = await tx.sale.findUnique({ where: { requestKey: d.requestKey }, include: { items: true, payment: true } });
    if (old) {
      if (old.gymId !== ctx.gym.id || old.actorId !== ctx.user.id || old.payment?.method !== d.method || old.payment?.reference !== (d.reference || null) || (!cash && (!old.payment?.evidenceBytes || !Buffer.from(old.payment.evidenceBytes).equals(Buffer.from(evidence!.bytes)) || old.payment.evidenceMimeType !== evidence!.mimeType)) || old.items.length !== d.items.length || !d.items.every(i => old.items.some(o => o.productId === i.productId && o.quantity === i.quantity))) throw conflict();
      return old.id;
    }
    const products = await tx.product.findMany({ where: { gymId: ctx.gym.id, id: { in: d.items.map(i => i.productId) }, isActive: true } });
    const items = d.items.map(i => {
      const p = products.find(p => p.id === i.productId);
      if (!p || p.stock - p.reservedStock < i.quantity || p.version !== i.version) throw conflict();
      return { productId: p.id, name: p.name, quantity: i.quantity, price: p.price, cost: p.cost };
    });
    const total = items.reduce((sum, i) => sum.plus(i.price.mul(i.quantity)), new Prisma.Decimal(0));
    if (total.greaterThan("9999999999.99")) throw conflict();
    const shift = cash ? await tx.cashShift.findFirst({where:{gymId:ctx.gym.id,actorId:ctx.user.id,closedAt:null}}) : null;
    const sale = await tx.sale.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, requestKey: d.requestKey, total, items: { create: items }, payment: { create: { amount: total, cashShiftId: shift?.id, method: d.method, status: cash ? "CONFIRMED" : "PENDING", reference: d.reference || null, ...(!cash && evidence ? { evidenceBytes: new Uint8Array(evidence.bytes), evidenceMimeType: evidence.mimeType } : {}) } } } });
    for (const i of items) {
      await tx.product.update({ where: { id: i.productId }, data: { ...(cash ? { stock: { decrement: i.quantity } } : { reservedStock: { increment: i.quantity } }), version: { increment: 1 } } });
      if (cash) await tx.inventoryMovement.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, productId: i.productId, delta: -i.quantity, reason: "Venta confirmada", saleId: sale.id, requestKey: randomUUID() } });
    }
    await tx.auditLog.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, action: cash ? "SALE_CONFIRMED" : "SALE_TRANSFER_PENDING", entity: "Sale", entityId: sale.id, metadata: { total: total.toFixed(2) } } });
    return sale.id;
  });
}

export async function decideSalePayment(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z.object({ id: z.string().min(1), decision: z.enum(["CONFIRMED", "REJECTED"]), reason: z.string().trim().max(500).default("") })
    .refine(v => v.decision !== "REJECTED" || v.reason.length >= 10, "Explica el rechazo con al menos 10 caracteres").parse(input);
  return getDb().$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.gym.id},0))`;
    const payment = await tx.salePayment.findFirst({ where: { saleId: d.id, gymId: ctx.gym.id, method: "TRANSFER" }, include: { sale: { include: { items: true } } } });
    if (!payment) throw conflict();
    if (payment.status === d.decision) return payment.saleId;
    if (payment.status !== "PENDING") throw conflict();
    for (const item of payment.sale.items) {
      await tx.product.update({ where: { id_gymId: { id: item.productId, gymId: ctx.gym.id } }, data: {
        reservedStock: { decrement: item.quantity }, version: { increment: 1 },
        ...(d.decision === "CONFIRMED" ? { stock: { decrement: item.quantity } } : {}),
      } });
      if (d.decision === "CONFIRMED") await tx.inventoryMovement.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, productId: item.productId, saleId: payment.saleId, delta: -item.quantity, reason: "Venta por transferencia confirmada", requestKey: randomUUID() } });
    }
    await tx.salePayment.update({ where: { saleId_gymId: { saleId: payment.saleId, gymId: ctx.gym.id } }, data: { status: d.decision, decidedById: ctx.user.id, decidedAt: new Date(), rejectionReason: d.decision === "REJECTED" ? d.reason : null } });
    await tx.auditLog.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, action: `SALE_${d.decision}`, entity: "Sale", entityId: payment.saleId, metadata: { reason: d.reason, total: payment.amount.toFixed(2) } } });
    return payment.saleId;
  });
}
