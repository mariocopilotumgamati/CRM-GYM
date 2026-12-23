import "server-only";
import sharp from "sharp";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { formatCivilDate, formatDateTime, formatMoney, formatPhone } from "@/lib/format";
import { Prisma } from "@/generated/prisma/client";

export type ReceiptKind = "PAYMENT" | "SALE";

/** Recibo interno ya listo para mostrar: textos formateados, sin Decimal ni fechas crudas. */
export type Receipt = {
  kind: ReceiptKind;
  id: string;
  /** Número corto y legible; el id completo queda en `id`. */
  number: string;
  title: string;
  gym: { name: string; whatsapp: string; address: string; logoVersion: string | null };
  issuedAt: string;
  customer: string | null;
  cashier: string;
  method: string;
  reference: string | null;
  lines: { description: string; detail: string | null; quantity: number; unitPrice: string; total: string }[];
  discount: { label: string; amount: string } | null;
  total: string;
  compensations: { label: string; amount: string; date: string; reason: string }[];
  /** Neto después de anulaciones y devoluciones; null si no hubo ninguna. */
  net: string | null;
};

const methodLabel = (method: string) => (method === "CASH" ? "Efectivo" : "Transferencia");
const shortNumber = (kind: ReceiptKind, id: string) =>
  `${kind === "PAYMENT" ? "C" : "V"}-${id.slice(-8).toUpperCase()}`;

/**
 * Recibo de un cobro de membresía o de una venta, solo si está confirmado. STAFF solo obtiene los que registró.
 * Devuelve null si no existe en este gimnasio o aún no está confirmado.
 */
export async function getReceipt(ctx: AuthContext, kind: ReceiptKind, id: string): Promise<Receipt | null> {
  const db = getDb();
  const gymQuery = db.gym.findUniqueOrThrow({
    where: { id: ctx.gym.id },
    select: { name: true, whatsapp: true, publicAddress: true, brandVersion: true, logo: { select: { gymId: true } } },
  });
  const compensationSelect = {
    select: { kind: true, amount: true, reason: true, createdAt: true },
    orderBy: { revision: "asc" as const },
  };
  if (kind === "PAYMENT") {
    const [gym, p] = await Promise.all([
      gymQuery,
      db.payment.findFirst({
        where: {
          id,
          gymId: ctx.gym.id,
          status: "CONFIRMED",
          ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}),
        },
        include: {
          membership: { include: { customer: { select: { firstName: true, lastName: true, code: true } } } },
          recordedBy: { select: { name: true } },
          compensations: compensationSelect,
        },
      }),
    ]);
    if (!p) return null;
    const m = p.membership;
    return build(gym, {
      kind,
      id: p.id,
      issuedAt: p.decidedAt ?? p.createdAt,
      customer: `${m.customer.firstName} ${m.customer.lastName} · ${m.customer.code}`,
      cashier: p.recordedBy.name,
      method: p.method,
      reference: p.reference,
      lines: [
        {
          description: `Membresía ${m.planName}`,
          detail: `Vigencia del ${formatCivilDate(m.startDate)} al ${formatCivilDate(m.endDate)}`,
          quantity: 1,
          unitPrice: p.amount,
          total: p.amount,
        },
      ],
      discount: null,
      total: p.amount,
      compensations: p.compensations,
    });
  }
  const [gym, sale] = await Promise.all([
    gymQuery,
    db.sale.findFirst({
      where: {
        id,
        gymId: ctx.gym.id,
        payment: { status: "CONFIRMED" },
        ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}),
      },
      include: {
        items: { orderBy: { id: "asc" } },
        promotion: { select: { name: true } },
        actor: { select: { name: true } },
        payment: { include: { compensations: compensationSelect } },
      },
    }),
  ]);
  if (!sale?.payment) return null;
  return build(gym, {
    kind,
    id: sale.id,
    issuedAt: sale.payment.decidedAt ?? sale.createdAt,
    customer: null,
    cashier: sale.actor.name,
    method: sale.payment.method,
    reference: sale.payment.reference,
    lines: sale.items.map((item) => ({
      description: item.name,
      detail: item.basePrice.greaterThan(item.price) ? `Precio de lista ${formatMoney(item.basePrice)}` : null,
      quantity: item.quantity,
      unitPrice: item.price,
      total: item.price.mul(item.quantity),
    })),
    discount: sale.discountAmount.greaterThan(0)
      ? { label: sale.promotion?.name ?? "Promoción aplicada", amount: sale.discountAmount }
      : null,
    total: sale.total,
    compensations: sale.payment.compensations,
  });
}

type Money = Prisma.Decimal;
function build(
  gym: { name: string; whatsapp: string; publicAddress: string; brandVersion: number; logo: { gymId: string } | null },
  r: {
    kind: ReceiptKind;
    id: string;
    issuedAt: Date;
    customer: string | null;
    cashier: string;
    method: string;
    reference: string | null;
    lines: { description: string; detail: string | null; quantity: number; unitPrice: Money; total: Money }[];
    discount: { label: string; amount: Money } | null;
    total: Money;
    compensations: { kind: string; amount: Money; reason: string; createdAt: Date }[];
  },
): Receipt {
  const refunded = r.compensations.reduce((sum, c) => sum.plus(c.amount), new Prisma.Decimal(0));
  return {
    kind: r.kind,
    id: r.id,
    number: shortNumber(r.kind, r.id),
    title: r.kind === "PAYMENT" ? "Recibo de cobro" : "Recibo de venta",
    gym: {
      name: gym.name,
      whatsapp: gym.whatsapp ? formatPhone(gym.whatsapp) : "",
      address: gym.publicAddress,
      logoVersion: gym.logo ? String(gym.brandVersion) : null,
    },
    issuedAt: formatDateTime(r.issuedAt),
    customer: r.customer,
    cashier: r.cashier,
    method: methodLabel(r.method),
    reference: r.reference,
    lines: r.lines.map((l) => ({
      description: l.description,
      detail: l.detail,
      quantity: l.quantity,
      unitPrice: formatMoney(l.unitPrice),
      total: formatMoney(l.total),
    })),
    discount: r.discount && { label: r.discount.label, amount: formatMoney(r.discount.amount) },
    total: formatMoney(r.total),
    compensations: r.compensations.map((c) => ({
      label: c.kind === "VOID" ? "Anulación" : "Devolución",
      amount: formatMoney(c.amount),
      date: formatDateTime(c.createdAt),
      reason: c.reason,
    })),
    net: r.compensations.length ? formatMoney(r.total.minus(refunded)) : null,
  };
}

/** Logo del gimnasio como PNG en data URI (el generador de imágenes no lee WebP); null si no hay logo. */
export async function receiptLogoDataUri(ctx: AuthContext) {
  const logo = await getDb().gymLogo.findUnique({ where: { gymId: ctx.gym.id }, select: { bytes: true } });
  if (!logo) return null;
  const png = await sharp(Buffer.from(logo.bytes))
    .resize(240, 240, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
