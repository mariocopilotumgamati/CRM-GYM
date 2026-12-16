import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError, publicError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { requestMembership, saveCustomer } from "./customers";
import { recordPayment, validateEvidence } from "./payments";
import { cashShiftRequired, openShiftOf } from "@/lib/cash-shift";

/** El cliente quedó guardado, pero falta completar el cobro. */
export class EnrollmentIncomplete extends Error {
  constructor(
    readonly customerId: string,
    readonly reason: string,
  ) {
    super(reason);
  }
}

const schema = z.object({
  customerId: z.string().max(128).default(""),
  planId: z.string().min(1),
  startDate: z.string(),
  requestKey: z.string().uuid(),
  paymentKey: z.string().uuid(),
  method: z.enum(["CASH", "TRANSFER"]),
  reference: z.string().trim().max(120).default(""),
  received: z.boolean().default(false),
  expectedTotal: z.string().optional(),
  expectedPromotionId: z.string().optional(),
});

/**
 * Inscribe o renueva y cobra en un solo envío. Reutiliza las reglas existentes: solo un cobro
 * confirmado activa la membresía; una transferencia queda pendiente de ADMIN.
 */
export async function enrollAndCharge(
  ctx: AuthContext,
  input: Record<string, unknown>,
  evidence?: { bytes: Uint8Array; mimeType: string },
) {
  const d = schema.parse(input);
  // Lo que puede revisarse del cobro se revisa antes de guardar nada.
  if (d.method === "CASH" && !d.received) throw new AppError("CASH_REQUIRED", "Confirma el efectivo recibido.", 400);
  // Sin turno abierto no se inscribe a medias: se avisa antes de crear socio o membresía.
  if (d.method === "CASH" && !(await openShiftOf(getDb(), ctx.gym.id, ctx.user.id))) throw cashShiftRequired();
  if (d.method === "TRANSFER") {
    if (d.reference.length < 3 || !evidence)
      throw new AppError("EVIDENCE_REQUIRED", "Adjunta comprobante y referencia de transferencia.", 400);
    validateEvidence(evidence.bytes, evidence.mimeType);
  }
  const repeated = await getDb().membership.findFirst({
    where: { requestKey: d.requestKey, gymId: ctx.gym.id },
    select: { customerId: true },
  });
  let customerId = d.customerId || repeated?.customerId;
  if (!customerId) {
    if (
      !(await getDb().membershipPlan.findFirst({
        where: { id: d.planId, gymId: ctx.gym.id, isActive: true },
        select: { id: true },
      }))
    )
      throw new AppError("PLAN", "El plan ya no está disponible. Recarga la página.", 409);
    customerId = await saveCustomer(ctx, input);
  }
  try {
    const membershipId = await requestMembership(ctx, {
      customerId,
      planId: d.planId,
      startDate: d.startDate,
      requestKey: d.requestKey,
      expectedTotal: d.expectedTotal,
      expectedPromotionId: d.expectedPromotionId,
    });
    const paymentId = await recordPayment(
      ctx,
      { membershipId, method: d.method, reference: d.reference, requestKey: d.paymentKey },
      d.method === "TRANSFER" ? evidence : undefined,
    );
    return { customerId, paymentId };
  } catch (error) {
    throw new EnrollmentIncomplete(customerId, publicError(error).error);
  }
}
