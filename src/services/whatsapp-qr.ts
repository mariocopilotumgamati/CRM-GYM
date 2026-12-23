import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Customer, OfficialMessage, Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { whatsappNumber } from "@/lib/whatsapp";
import { customerQrPng } from "@/lib/qr-image";
import { todayGuatemala } from "@/lib/membership-rules";
import { whatsappConfig } from "./whatsapp-config";
import { messageId, qrImageLink, sendTemplate } from "./whatsapp-transport";
import { lockGym } from "@/lib/tenant-lock";

type Config = ReturnType<typeof whatsappConfig>;
const conflict = () =>
  new AppError(
    "QR_MESSAGE_CONFLICT",
    "La solicitud de QR cambió. Recarga la ficha y revisa el estado antes de reenviar.",
    409,
  );
type Kind = "qrWelcome" | "qrReentry";
type Template = { template: string; language: string };
const approved = (config: Config, chosen: Template) =>
  config.templates.some(
    (t) => t.name === chosen.template && t.language === chosen.language && t.header === "IMAGE" && t.parameters === 1,
  );

export function qrWelcomeConfig(slug: string, kind: Kind = "qrWelcome") {
  const config = whatsappConfig(slug),
    message = config[kind];
  if (!message || !approved(config, message)) {
    throw new AppError(
      "WA_QR_CONFIG",
      `Configura la plantilla aprobada de ${kind === "qrReentry" ? "reingreso" : "bienvenida"} con encabezado de imagen y un parámetro (nombre). Puedes usar el envío manual.`,
      503,
    );
  }
  return { config, message };
}

/** Caller owns the gym transaction lock. Never persists the QR token or PNG. */
async function insertQrJob(
  tx: Prisma.TransactionClient,
  ctx: AuthContext,
  customer: Customer,
  requestKey: string,
  scheduleKey: string,
  kind: Kind = "qrWelcome",
) {
  const { config, message } = qrWelcomeConfig(ctx.gym.slug, kind);
  const row = await tx.officialMessage.create({
    data: {
      gymId: ctx.gym.id,
      actorId: ctx.user.id,
      customerId: customer.id,
      requestKey,
      scheduleKey,
      source: "QR_WELCOME",
      qrVersion: customer.qrVersion,
      phone: whatsappNumber(customer.whatsapp),
      phoneId: config.phoneId,
      template: message.template,
      language: message.language,
      parameters: [customer.firstName],
    },
  });
  await tx.auditLog.create({
    data: {
      gymId: ctx.gym.id,
      actorId: ctx.user.id,
      action: "QR_MESSAGE_QUEUED",
      entity: "OfficialMessage",
      entityId: row.id,
    },
  });
  return row.id;
}

/**
 * Se llama al confirmar un pago, dentro de su transacción y con el candado del gimnasio.
 * Primera membresía pagada: bienvenida. Pago tras haber vencido: reingreso. Renovación continua: nada.
 */
export async function enqueuePaidQr(tx: Prisma.TransactionClient, ctx: AuthContext, membershipId: string) {
  const membership = await tx.membership.findFirstOrThrow({
    where: { id: membershipId, gymId: ctx.gym.id },
    include: { customer: true },
  });
  const previous = await tx.membership.findFirst({
    where: {
      gymId: ctx.gym.id,
      customerId: membership.customerId,
      id: { not: membershipId },
      status: { not: "CANCELLED" },
      payments: { some: { status: "CONFIRMED" } },
    },
    orderBy: { endDate: "desc" },
    select: { endDate: true },
  });
  if (previous && previous.endDate.toISOString().slice(0, 10) >= todayGuatemala()) return;
  const { customer } = membership;
  if (!customer.communicationConsent || !customer.whatsapp || !customer.qrToken || !customer.isActive) return;
  // Missing private configuration or invalid destination must not prevent the payment.
  const kind: Kind = previous ? "qrReentry" : "qrWelcome";
  try {
    qrWelcomeConfig(ctx.gym.slug, kind);
    whatsappNumber(customer.whatsapp);
  } catch {
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "QR_MESSAGE_MANUAL_REQUIRED",
        entity: "Customer",
        entityId: customer.id,
      },
    });
    return;
  }
  const scheduleKey = previous ? `qr-reentry:${membershipId}` : `qr-welcome:${customer.id}:${customer.qrVersion}`;
  if (await tx.officialMessage.findFirst({ where: { gymId: ctx.gym.id, scheduleKey } })) return;
  await insertQrJob(tx, ctx, customer, randomUUID(), scheduleKey, kind);
}

/** Zernio aún no reporta entrega: lo aceptado no bloquea un reenvío explícito. */
export function qrBlocking(slug: string) {
  let zernio = false;
  try {
    zernio = whatsappConfig(slug).provider === "zernio";
  } catch {
    /* Sin configuración no hay envíos. */
  }
  return ["QUEUED", "SENDING", "UNKNOWN", ...(zernio ? [] : ["SUBMITTED"])];
}

export async function resendCustomerQr(ctx: AuthContext, input: unknown) {
  if (!["ADMIN", "STAFF"].includes(ctx.user.role)) throw new AppError("FORBIDDEN", "Acceso no autorizado.", 403);
  const d = z
    .object({
      customerId: z.string().min(1),
      qrVersion: z.coerce.number().int().positive(),
      previousId: z.string().max(128).default(""),
      requestKey: z.string().uuid(),
    })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const scheduleKey = `qr-resend:${d.customerId}:${d.qrVersion}:${d.previousId || "first"}`;
    const old = await tx.officialMessage.findUnique({ where: { requestKey: d.requestKey } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.actorId !== ctx.user.id ||
        old.scheduleKey !== scheduleKey ||
        old.source !== "QR_WELCOME"
      )
        throw conflict();
      return old.id;
    }
    const sameClick = await tx.officialMessage.findFirst({ where: { gymId: ctx.gym.id, scheduleKey } });
    if (sameClick) return sameClick.id;
    const customer = await tx.customer.findFirst({
      where: {
        id: d.customerId,
        gymId: ctx.gym.id,
        isActive: true,
        communicationConsent: true,
        qrVersion: d.qrVersion,
      },
    });
    if (!customer?.qrToken || !customer.whatsapp)
      throw new AppError(
        "CONSENT",
        "Se requiere QR vigente, consentimiento y WhatsApp. Puedes preparar el envío manual cuando corresponda.",
        400,
      );
    const latest = await tx.officialMessage.findFirst({
      where: { gymId: ctx.gym.id, customerId: customer.id, source: "QR_WELCOME" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if ((latest?.id ?? "") !== d.previousId) throw conflict();
    if (latest && qrBlocking(ctx.gym.slug).includes(latest.status))
      throw new AppError(
        "QR_PENDING",
        "Ya hay un envío pendiente o sin confirmación. Revisa su estado antes de reenviar; no se creó otro trabajo.",
        409,
      );
    return insertQrJob(tx, ctx, customer, d.requestKey, scheduleKey);
  });
}

export const qrMessageLabels: Record<string, string> = {
  QUEUED: "En cola; todavía no enviado",
  SENDING: "En proceso",
  SUBMITTED: "Aceptado por Meta; envío sin confirmar",
  SENT: "Enviado (webhook)",
  DELIVERED: "Entregado (webhook)",
  READ: "Leído (webhook)",
  FAILED: "Fallido; disponible el flujo manual",
  UNKNOWN: "Resultado desconocido; revisar en Meta antes de reenviar",
  CANCELLED: "Cancelado; revisa consentimiento, número y QR",
};

/** No provider error bodies or exception messages are stored or logged. */
export async function dispatchQrMessage(job: OfficialMessage, config: Config, transport: typeof fetch) {
  const db = getDb();
  let messageStarted = false;
  const finish = async (status: string, retry = false) => {
    const canRetry = retry && job.attempts < 3;
    await db.officialMessage.updateMany({
      where: { id: job.id, gymId: job.gymId, status: "SENDING", attempts: job.attempts },
      data: {
        status: canRetry ? "QUEUED" : status,
        nextAttemptAt: canRetry ? new Date(Date.now() + job.attempts * 60000) : null,
      },
    });
  };
  const currentCustomer = async () => {
    if (process.env.WHATSAPP_SEND_ENABLED !== "true") return null;
    const customer = await db.customer.findFirst({
      where: {
        id: job.customerId,
        gymId: job.gymId,
        isActive: true,
        communicationConsent: true,
        qrVersion: job.qrVersion!,
      },
    });
    if (!customer?.qrToken || whatsappNumber(customer.whatsapp) !== job.phone || config.phoneId !== job.phoneId)
      return null;
    return customer;
  };
  try {
    const configured = [config.qrWelcome, config.qrReentry].some(
      (m) => m?.template === job.template && m.language === job.language,
    );
    if (!configured || !approved(config, job)) {
      await finish("FAILED");
      return;
    }
    const customer = await currentCustomer();
    if (!customer) {
      await finish("CANCELLED");
      return;
    }
    const zernio = config.provider === "zernio";
    let mediaId = job.mediaId;
    if (!zernio && !mediaId) {
      const form = new FormData();
      form.set("messaging_product", "whatsapp");
      form.set("type", "image/png");
      form.set(
        "file",
        new Blob([new Uint8Array(await customerQrPng(customer.qrToken!))], { type: "image/png" }),
        "qr.png",
      );
      const response = await transport(`https://graph.facebook.com/${config.version}/${config.phoneId}/media`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}` },
        body: form,
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        await finish("FAILED", response.status === 429 || response.status >= 500);
        return;
      }
      mediaId = z.object({ id: z.string().regex(/^\d+$/).max(128) }).parse(await response.json()).id;
      const stored = await db.officialMessage.updateMany({
        where: { id: job.id, gymId: job.gymId, status: "SENDING", attempts: job.attempts },
        data: { mediaId },
      });
      if (!stored.count) return;
    }
    // Consent, destination and QR may change while the upload is in progress.
    if (!(await currentCustomer())) {
      await finish("CANCELLED");
      return;
    }
    if (
      !(await db.officialMessage.count({
        where: { id: job.id, gymId: job.gymId, status: "SENDING", attempts: job.attempts },
      }))
    )
      return;
    const parameters = z.array(z.string().max(500)).length(1).parse(job.parameters);
    // El enlace se firma antes de marcar el envío: una URL pública mal configurada falla sin enviar.
    const header = zernio ? { link: qrImageLink(job.id, config.token) } : { id: mediaId! };
    messageStarted = true;
    const response = await sendTemplate(
      config,
      { to: job.phone, template: job.template, language: job.language, parameters, header },
      transport,
      job.requestKey,
    );
    if (!response.ok) {
      await finish(response.status >= 500 ? "UNKNOWN" : "FAILED", response.status === 429);
      return;
    }
    const providerId = await messageId(config, response);
    await db.officialMessage.updateMany({
      where: { id: job.id, gymId: job.gymId, status: { in: ["SENDING", "UNKNOWN"] }, attempts: job.attempts },
      data: { status: "SUBMITTED", providerId, nextAttemptAt: null },
    });
    return providerId;
  } catch {
    await finish(messageStarted ? "UNKNOWN" : "FAILED", !messageStarted);
  }
}

/** Estado del envío del QR por WhatsApp oficial de un socio: sus datos de contacto y el último envío. */
export async function getQrWhatsappState(ctx: AuthContext, customerId: string) {
  const db = getDb();
  const customer = await db.customer.findFirst({
    where: { id: customerId, gymId: ctx.gym.id },
    select: { isActive: true, communicationConsent: true, whatsapp: true, qrToken: true, qrVersion: true },
  });
  if (!customer) return null;
  const latest = await db.officialMessage.findFirst({
    where: { gymId: ctx.gym.id, customerId, source: "QR_WELCOME" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, template: true, status: true, attempts: true, nextAttemptAt: true },
  });
  return { customer, latest };
}
