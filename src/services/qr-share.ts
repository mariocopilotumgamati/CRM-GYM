import "server-only";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { todayGuatemala } from "@/lib/membership-rules";
import { defaultQrKind, type QrMessageKind } from "@/lib/qr-message";
import { whatsappNumber } from "@/lib/whatsapp";

export type QrShareState =
  | {
      ready: true;
      customerId: string;
      name: string;
      phone: string;
      qrVersion: number;
      validUntil: string | null;
      planName: string | null;
      defaultKind: QrMessageKind;
    }
  | { ready: false; missing: string[] };

/** Solo lectura: datos para el envío asistido del QR. Filtra por gimnasio de la sesión. */
export async function qrShareState(ctx: AuthContext, customerId: string): Promise<QrShareState> {
  const db = getDb();
  const customer = await db.customer.findFirst({
    where: { id: customerId, gymId: ctx.gym.id },
    include: {
      memberships: {
        where: { status: "ACTIVE" },
        orderBy: { endDate: "desc" },
        take: 1,
        select: { endDate: true, planName: true },
      },
    },
  });
  if (!customer || !customer.isActive) return { ready: false, missing: ["cliente activo"] };
  let phone = "";
  try {
    if (customer.whatsapp) phone = whatsappNumber(customer.whatsapp);
  } catch {
    phone = "";
  }
  const missing = [
    !customer.communicationConsent && "consentimiento de comunicación",
    !phone && "número de WhatsApp válido",
    !customer.qrToken && "QR emitido",
  ].filter((item): item is string => !!item);
  if (missing.length) return { ready: false, missing };
  const paidRecently =
    (await db.payment.count({
      where: {
        gymId: ctx.gym.id,
        status: "CONFIRMED",
        createdAt: { gte: new Date(Date.now() - 3 * 86_400_000) },
        membership: { customerId },
      },
    })) > 0;
  const history = await db.membership.findMany({
    where: { gymId: ctx.gym.id, customerId, status: { not: "CANCELLED" }, payments: { some: { status: "CONFIRMED" } } },
    select: { endDate: true },
  });
  return {
    ready: true,
    customerId,
    name: customer.firstName,
    phone,
    qrVersion: customer.qrVersion,
    validUntil: customer.memberships[0]?.endDate.toISOString().slice(0, 10) ?? null,
    planName: customer.memberships[0]?.planName ?? null,
    defaultKind: defaultQrKind(
      history.map((m) => ({ endDate: m.endDate, paid: true })),
      todayGuatemala(),
      paidRecently,
    ),
  };
}
