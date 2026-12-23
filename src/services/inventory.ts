import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { prepareProductImage } from "@/lib/security/product-image";
import { productImageUrl } from "@/lib/product-image";
import { validateEvidence } from "@/services/payments";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { barcodeSchema, type ScannedProduct } from "@/lib/product-barcode";
import { bestPromotionQuote, discountedUnitPrices } from "@/lib/promotion-rules";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";
import { cashShiftRequired, openShiftOf } from "@/lib/cash-shift";
import { getAvailablePromotions } from "@/services/promotions";

const money = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/);
const conflict = () =>
  new AppError("CONFLICT", "El registro cambió o no está disponible. Recarga y revisa el stock.", 409);
function admin(ctx: AuthContext) {
  assertAdmin(ctx, "Solo ADMIN administra inventario.");
}
export async function saveProduct(ctx: AuthContext, input: unknown, image?: Uint8Array) {
  admin(ctx);
  const png = image ? await prepareProductImage(image) : undefined;
  const d = z
    .object({
      id: z.string().optional(),
      version: z.coerce.number().int().positive().default(1),
      sku: z.string().trim().max(60).optional(),
      barcode: barcodeSchema,
      name: z.string().trim().min(1).max(120),
      category: z.string().trim().min(1).max(80).default("General"),
      cost: money,
      price: money,
      minimumStock: z.coerce.number().int().min(0).max(1000000).default(0),
      initialStock: z.coerce.number().int().min(0).max(1000000).default(0),
      isActive: z.boolean().default(true),
      removeImage: z.boolean().default(false),
    })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const { id, version, initialStock, removeImage, ...data } = d;
    let productId = id;
    if (id) {
      const updated = await tx.product.updateMany({
        where: { id, gymId: ctx.gym.id, version },
        data: { ...data, version: { increment: 1 } },
      });
      if (!updated.count) throw conflict();
    } else {
      const sku = data.sku?.trim().toUpperCase() || `P-${randomBytes(4).toString("hex").toUpperCase()}`;
      const product = await tx.product.create({ data: { ...data, sku, gymId: ctx.gym.id, stock: initialStock } });
      productId = product.id;
      if (initialStock > 0) {
        await tx.inventoryMovement.create({
          data: {
            gymId: ctx.gym.id,
            actorId: ctx.user.id,
            productId: product.id,
            delta: initialStock,
            reason: "Stock inicial al agregar producto",
            requestKey: randomUUID(),
          },
        });
      }
    }
    if (png)
      await tx.productImage.upsert({
        where: { productId: productId! },
        create: { gymId: ctx.gym.id, productId: productId!, bytes: png },
        update: { bytes: png },
      });
    else if (removeImage) await tx.productImage.deleteMany({ where: { gymId: ctx.gym.id, productId: productId! } });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "PRODUCT_SAVED",
        entity: "Product",
        entityId: productId,
      },
    });
    return productId!;
  });
}
export async function lookupProduct(ctx: AuthContext, input: unknown): Promise<ScannedProduct> {
  const d = z
    .object({ code: z.string().trim().min(1).max(60), purpose: z.enum(["sale", "stock"]).default("sale") })
    .parse(input);
  if (d.purpose === "stock") admin(ctx);
  const matches = await getDb().product.findMany({
    where: { gymId: ctx.gym.id, OR: [{ barcode: d.code }, { sku: d.code }] },
    take: 2,
    select: {
      id: true,
      sku: true,
      barcode: true,
      name: true,
      price: true,
      stock: true,
      reservedStock: true,
      version: true,
      isActive: true,
      image: { select: { updatedAt: true } },
    },
  });
  if (!matches.length)
    throw new AppError("NOT_FOUND", "No se encontró un producto con ese código de barras o SKU exacto.", 404);
  if (matches.length > 1)
    throw new AppError(
      "AMBIGUOUS_CODE",
      "El código coincide con el SKU y el código de barras de productos distintos. ADMIN debe corregir la coincidencia.",
      409,
    );
  const p = matches[0];
  if (d.purpose === "sale" && !p.isActive)
    throw new AppError("INACTIVE_PRODUCT", "El producto está inactivo para venta.", 409);
  if (d.purpose === "sale" && p.stock - p.reservedStock <= 0)
    throw new AppError("NO_STOCK", "El producto no tiene existencias disponibles para venta.", 409);
  return {
    id: p.id,
    sku: p.sku,
    barcode: p.barcode,
    name: p.name,
    price: p.price.toFixed(2),
    stock: p.stock - p.reservedStock,
    version: p.version,
    isActive: p.isActive,
    image: p.image ? productImageUrl(p.id, p.image.updatedAt) : null,
  };
}

export async function getProductImage(ctx: AuthContext, input: unknown) {
  const productId = z.string().min(1).max(128).parse(input);
  const image = await getDb().productImage.findFirst({
    where: { productId, gymId: ctx.gym.id },
    select: { bytes: true, updatedAt: true },
  });
  if (!image) throw new AppError("NOT_FOUND", "El producto no tiene foto.", 404);
  // `version` coincide con el `?v=` de productImageUrl: permite guardar en el navegador solo la foto vigente.
  return { bytes: image.bytes, version: String(image.updatedAt.getTime()) };
}

export async function getProductLabel(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const id = z.string().min(1).parse(input);
  const product = await getDb().product.findFirst({
    where: { id, gymId: ctx.gym.id, barcode: { not: null } },
    select: { name: true, sku: true, barcode: true },
  });
  if (!product) throw new AppError("NOT_FOUND", "Guarda un código de barras antes de imprimir la etiqueta.", 404);
  return product;
}
export async function adjustStock(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z
    .object({
      productId: z.string().min(1),
      delta: z.coerce
        .number()
        .int()
        .min(-1000000)
        .max(1000000)
        .refine((v) => v !== 0),
      reason: z.string().trim().min(10).max(500),
      requestKey: z.string().uuid(),
    })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.inventoryMovement.findUnique({ where: { requestKey: d.requestKey, gymId: ctx.gym.id } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.actorId !== ctx.user.id ||
        old.productId !== d.productId ||
        old.delta !== d.delta ||
        old.reason !== d.reason
      )
        throw conflict();
      return old.id;
    }
    const product = await tx.product.findFirst({ where: { id: d.productId, gymId: ctx.gym.id } });
    if (!product || product.stock + d.delta < product.reservedStock || product.stock + d.delta > 1000000)
      throw conflict();
    await tx.product.update({
      where: { id_gymId: { id: product.id, gymId: ctx.gym.id } },
      data: { stock: { increment: d.delta }, version: { increment: 1 } },
    });
    const movement = await tx.inventoryMovement.create({ data: { ...d, gymId: ctx.gym.id, actorId: ctx.user.id } });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "STOCK_ADJUSTED",
        entity: "InventoryMovement",
        entityId: movement.id,
        metadata: { delta: d.delta, reason: d.reason },
      },
    });
    return movement.id;
  });
}
export async function createSale(ctx: AuthContext, input: unknown, evidence?: { bytes: Uint8Array; mimeType: string }) {
  const d = z
    .object({
      method: z.enum(["CASH", "TRANSFER"]).default("CASH"),
      reference: z.string().trim().max(120).default(""),
      requestKey: z.string().uuid(),
      received: z.boolean().default(false),
      expectedTotal: z
        .string()
        .regex(/^\d{1,10}(\.\d{1,2})?$/)
        .optional(),
      expectedPromotionId: z.string().max(128).optional(),
      items: z
        .array(
          z.object({
            productId: z.string().min(1),
            quantity: z.coerce.number().int().min(1).max(10000),
            version: z.coerce.number().int().positive(),
          }),
        )
        .min(1)
        .max(50),
    })
    .parse(input);
  const cash = d.method === "CASH";
  if (cash && !d.received) throw new AppError("CASH_REQUIRED", "Confirma el efectivo recibido.", 400);
  if (!cash) {
    if (d.reference.length < 3 || !evidence)
      throw new AppError("EVIDENCE_REQUIRED", "Adjunta comprobante y referencia de transferencia.", 400);
    validateEvidence(evidence.bytes, evidence.mimeType);
  }
  if (new Set(d.items.map((i) => i.productId)).size !== d.items.length) throw conflict();
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.sale.findUnique({
      where: { requestKey: d.requestKey, gymId: ctx.gym.id },
      include: { items: true, payment: true },
    });
    if (old) {
      const oldQuantities = new Map<string, number>();
      for (const item of old.items)
        oldQuantities.set(item.productId, (oldQuantities.get(item.productId) ?? 0) + item.quantity);
      if (
        old.gymId !== ctx.gym.id ||
        old.actorId !== ctx.user.id ||
        old.payment?.method !== d.method ||
        old.payment?.reference !== (d.reference || null) ||
        (!cash &&
          (!old.payment?.evidenceBytes ||
            !Buffer.from(old.payment.evidenceBytes).equals(Buffer.from(evidence!.bytes)) ||
            old.payment.evidenceMimeType !== evidence!.mimeType)) ||
        oldQuantities.size !== d.items.length ||
        !d.items.every((i) => oldQuantities.get(i.productId) === i.quantity)
      )
        throw conflict();
      return old.id;
    }
    const products = await tx.product.findMany({
      where: { gymId: ctx.gym.id, id: { in: d.items.map((i) => i.productId) }, isActive: true },
    });
    const items = d.items.map((i) => {
      const p = products.find((p) => p.id === i.productId);
      if (!p || p.stock - p.reservedStock < i.quantity || p.version !== i.version) throw conflict();
      return { productId: p.id, name: p.name, quantity: i.quantity, price: p.price, cost: p.cost };
    });
    const now = new Date();
    const promotions = await tx.promotion.findMany({
      where: {
        gymId: ctx.gym.id,
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
        items: { some: { productId: { not: null } } },
      },
      include: { items: { select: { productId: true, planId: true, quantity: true } } },
    });
    const quote = bestPromotionQuote(
      items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.price.toFixed(2),
      })),
      promotions.map((promotion) => ({ ...promotion, value: promotion.value.toFixed(2) })),
      now,
    );
    if (
      d.expectedTotal !== undefined &&
      (d.expectedTotal !== quote.appliedTotal || (d.expectedPromotionId ?? "") !== (quote.promotionId ?? ""))
    ) {
      throw new AppError(
        "QUOTE_CHANGED",
        "El precio o la promoción cambió. No se registró la venta; revisa el nuevo total y confirma de nuevo.",
        409,
      );
    }
    const total = new Prisma.Decimal(quote.appliedTotal);
    if (total.isZero())
      throw new AppError("FREE_SALE", "La promoción no puede dejar una venta sin un cobro confirmado.", 409);
    if (total.greaterThan("9999999999.99")) throw conflict();
    const saleItems = items.flatMap((item, index) => {
      const allocation = quote.itemDiscounts[index];
      const discounted = allocation.quantity
        ? discountedUnitPrices(item.price.toFixed(2), allocation.quantity, allocation.amount)
        : [];
      const lines = [
        ...discounted,
        ...(item.quantity > allocation.quantity
          ? [{ quantity: item.quantity - allocation.quantity, unitPrice: item.price.toFixed(2) }]
          : []),
      ];
      return lines.map((line) => ({
        ...item,
        quantity: line.quantity,
        basePrice: item.price,
        price: new Prisma.Decimal(line.unitPrice),
      }));
    });
    const shift = cash ? await openShiftOf(tx, ctx.gym.id, ctx.user.id) : null;
    if (cash && !shift) throw cashShiftRequired();
    if (
      new Prisma.Decimal(quote.baseTotal).greaterThan("9999999999.99") ||
      new Prisma.Decimal(quote.discountAmount).greaterThan("9999999999.99")
    )
      throw conflict();
    const sale = await tx.sale.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        requestKey: d.requestKey,
        total,
        discountAmount: new Prisma.Decimal(quote.discountAmount),
        promotionId: quote.promotionId ?? null,
        items: { create: saleItems },
        payment: {
          create: {
            amount: total,
            cashShiftId: shift?.id,
            method: d.method,
            status: cash ? "CONFIRMED" : "PENDING",
            reference: d.reference || null,
            ...(!cash && evidence
              ? { evidenceBytes: new Uint8Array(evidence.bytes), evidenceMimeType: evidence.mimeType }
              : {}),
          },
        },
      },
    });
    for (const i of items) {
      await tx.product.update({
        where: { id_gymId: { id: i.productId, gymId: ctx.gym.id } },
        data: {
          ...(cash ? { stock: { decrement: i.quantity } } : { reservedStock: { increment: i.quantity } }),
          version: { increment: 1 },
        },
      });
      if (cash)
        await tx.inventoryMovement.create({
          data: {
            gymId: ctx.gym.id,
            actorId: ctx.user.id,
            productId: i.productId,
            delta: -i.quantity,
            reason: "Venta confirmada",
            saleId: sale.id,
            requestKey: randomUUID(),
          },
        });
    }
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: cash ? "SALE_CONFIRMED" : "SALE_TRANSFER_PENDING",
        entity: "Sale",
        entityId: sale.id,
        metadata: {
          total: total.toFixed(2),
          baseTotal: quote.baseTotal,
          discountAmount: quote.discountAmount,
          promotionId: quote.promotionId ?? null,
        },
      },
    });
    return sale.id;
  });
}

export async function decideSalePayment(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z
    .object({
      id: z.string().min(1),
      decision: z.enum(["CONFIRMED", "REJECTED"]),
      reason: z.string().trim().max(500).default(""),
    })
    .refine((v) => v.decision !== "REJECTED" || v.reason.length >= 10, "Explica el rechazo con al menos 10 caracteres")
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const payment = await tx.salePayment.findFirst({
      where: { saleId: d.id, gymId: ctx.gym.id, method: "TRANSFER" },
      include: { sale: { include: { items: true } } },
    });
    if (!payment) throw conflict();
    if (payment.status === d.decision) return payment.saleId;
    if (payment.status !== "PENDING") throw conflict();
    for (const item of payment.sale.items) {
      await tx.product.update({
        where: { id_gymId: { id: item.productId, gymId: ctx.gym.id } },
        data: {
          reservedStock: { decrement: item.quantity },
          version: { increment: 1 },
          ...(d.decision === "CONFIRMED" ? { stock: { decrement: item.quantity } } : {}),
        },
      });
      if (d.decision === "CONFIRMED")
        await tx.inventoryMovement.create({
          data: {
            gymId: ctx.gym.id,
            actorId: ctx.user.id,
            productId: item.productId,
            saleId: payment.saleId,
            delta: -item.quantity,
            reason: "Venta por transferencia confirmada",
            requestKey: randomUUID(),
          },
        });
    }
    await tx.salePayment.update({
      where: { saleId_gymId: { saleId: payment.saleId, gymId: ctx.gym.id } },
      data: {
        status: d.decision,
        decidedById: ctx.user.id,
        decidedAt: new Date(),
        rejectionReason: d.decision === "REJECTED" ? d.reason : null,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: `SALE_${d.decision}`,
        entity: "Sale",
        entityId: payment.saleId,
        metadata: { reason: d.reason, total: payment.amount.toFixed(2) },
      },
    });
    return payment.saleId;
  });
}

/** Pantalla Vender: productos con existencias, promociones vigentes, turno abierto y últimas 50 ventas (STAFF: las suyas). */
export async function getSalesBoard(ctx: AuthContext) {
  const [products, availablePromotions, shift] = await Promise.all([
    getDb().product.findMany({
      where: { gymId: ctx.gym.id, isActive: true, stock: { gt: 0 } },
      orderBy: { name: "asc" },
      take: 500,
      select: {
        id: true,
        sku: true,
        name: true,
        category: true,
        minimumStock: true,
        price: true,
        stock: true,
        reservedStock: true,
        version: true,
        image: { select: { updatedAt: true } },
      },
    }),
    getAvailablePromotions(ctx, "product"),
    openShiftOf(getDb(), ctx.gym.id, ctx.user.id),
  ]);
  const sales = await getDb().sale.findMany({
    where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { payment: { select: { status: true, _count: { select: { compensations: true } } } } },
  });
  return { products, availablePromotions, shift, sales };
}

/** Detalle de una venta; STAFF solo abre las que registró. */
export function getSaleDetail(ctx: AuthContext, id: string) {
  return getDb().sale.findFirst({
    where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: {
      items: true,
      promotion: { select: { name: true } },
      payment: { select: { id: true, status: true, method: true, reference: true, rejectionReason: true } },
      actor: { select: { name: true } },
    },
  });
}

/** Pantalla Inventario (ADMIN): productos filtrados, últimos 50 movimientos y categorías. `f` es el filtro de existencias. */
export async function getInventoryBoard(ctx: AuthContext, { q, f, cat }: { q: string; f: string; cat: string }) {
  assertAdmin(ctx, "Solo administración revisa el inventario.");
  // Productos, movimientos y categorías no dependen entre sí: se piden a la vez.
  const foundQuery = getDb().product.findMany({
    where: {
      gymId: ctx.gym.id,
      ...(cat ? { category: cat } : {}),
      ...(f === "active" ? { isActive: true } : f === "inactive" ? { isActive: false } : {}),
      OR: [
        { name: { contains: q.slice(0, 120), mode: "insensitive" } },
        { sku: { contains: q.slice(0, 120), mode: "insensitive" } },
        { barcode: q.slice(0, 60) },
      ],
    },
    orderBy: { name: "asc" },
    take: f === "low" ? 500 : 100,
    include: { image: { select: { updatedAt: true } } },
  });
  const movementsQuery = getDb().inventoryMovement.findMany({
    where: { gymId: ctx.gym.id },
    include: { product: { select: { name: true } }, actor: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const categoriesQuery = getDb().product.findMany({
    where: { gymId: ctx.gym.id },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
    take: 12,
  });
  const [found, movements, categoryRows] = await Promise.all([foundQuery, movementsQuery, categoriesQuery]);
  return { found, movements, categoryRows };
}
