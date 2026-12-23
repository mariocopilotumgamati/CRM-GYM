import "server-only";
import { createHmac, createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { whatsappNumber } from "@/lib/whatsapp";
import { todayGuatemala } from "@/lib/membership-rules";
import { whatsappConfig } from "./whatsapp-config";
export { whatsappConfig } from "./whatsapp-config";
import { dispatchQrMessage } from "./whatsapp-qr";
import { messageId, sendTemplate } from "./whatsapp-transport";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";
const reminderTemplate = (config: ReturnType<typeof whatsappConfig>) => {
  const reminder = config.membershipReminder;
  if (!reminder) return null;
  if (
    !config.templates.some(
      (t) => t.name === reminder.template && t.language === reminder.language && t.parameters === 3,
    )
  )
    throw new AppError(
      "WA_REMINDER_CONFIG",
      "La plantilla de vencimiento debe estar aprobada y tener tres parámetros.",
      503,
    );
  return reminder;
};
const addDays = (date: string, days: number) =>
  new Date(new Date(`${date}T00:00:00.000Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
export async function queueOfficialMessage(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN prepara envíos oficiales.");
  const d = z
    .object({
      customerId: z.string().min(1),
      template: z.string().max(128),
      language: z.string().max(20),
      parameters: z.array(z.string().trim().max(500)).max(10),
      requestKey: z.string().uuid(),
    })
    .parse(input);
  const config = whatsappConfig(ctx.gym.slug),
    chosen = config.templates.find((t) => t.name === d.template && t.language === d.language && !t.header);
  if (!chosen) throw new AppError("TEMPLATE", "Selecciona una plantilla aprobada.", 400);
  if (chosen.parameters !== d.parameters.length)
    throw new AppError(
      "TEMPLATE_PARAMETERS",
      `La plantilla ${chosen.name} requiere ${chosen.parameters} ${chosen.parameters === 1 ? "variable" : "variables"}, una por línea; escribiste ${d.parameters.length}.`,
      400,
    );
  // Meta rechaza variables vacías: el envío fallaría sin que nadie supiera por qué.
  const empty = d.parameters.findIndex((p) => !p);
  if (empty >= 0)
    throw new AppError(
      "TEMPLATE_PARAMETERS",
      `La variable ${empty + 1} está vacía. Escribe un valor en cada línea.`,
      400,
    );
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const c = await tx.customer.findFirst({
      where: { id: d.customerId, gymId: ctx.gym.id, isActive: true, communicationConsent: true },
    });
    if (!c?.whatsapp) throw new AppError("CONSENT", "Se requiere consentimiento, número válido y cliente activo.", 400);
    const phone = whatsappNumber(c.whatsapp);
    const old = await tx.officialMessage.findUnique({ where: { requestKey: d.requestKey } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.actorId !== ctx.user.id ||
        old.customerId !== c.id ||
        old.template !== d.template ||
        old.language !== d.language ||
        old.phone !== phone ||
        JSON.stringify(old.parameters) !== JSON.stringify(d.parameters)
      )
        throw new AppError("CONFLICT", "Solicitud duplicada con contenido distinto.", 409);
      return old.id;
    }
    const row = await tx.officialMessage.create({
      data: { ...d, gymId: ctx.gym.id, actorId: ctx.user.id, phone, phoneId: config.phoneId },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "OFFICIAL_MESSAGE_QUEUED",
        entity: "OfficialMessage",
        entityId: row.id,
      },
    });
    return row.id;
  });
}
export async function enqueueMembershipReminders(slug: string, today = todayGuatemala()) {
  if (process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED !== "true")
    return { disabled: true, queued: 0, skippedInvalidPhone: 0 };
  const config = whatsappConfig(slug),
    reminder = reminderTemplate(config);
  if (!reminder)
    throw new AppError("WA_REMINDER_CONFIG", "Configura una plantilla aprobada para recordatorios de membresía.", 503);
  const start = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .parse(today),
    end = addDays(start, reminder.daysBefore);
  const db = getDb(),
    gym = await db.gym.findFirst({
      where: { slug, isActive: true, OR: [{ licenseUntil: null }, { licenseUntil: { gt: new Date() } }] },
      select: { id: true, slug: true },
    });
  if (!gym) throw new AppError("GYM", "Gimnasio no disponible.", 400);
  return db.$transaction(async (tx) => {
    await lockGym(tx, gym.id);
    const memberships = await tx.$queryRaw<
      Array<{ id: string; customerId: string; firstName: string; whatsapp: string; planName: string; endDate: string }>
    >`
   SELECT m.id,m."customerId",c."firstName",c.whatsapp,m."planName",m."endDate"::text AS "endDate"
   FROM "Membership" m
   JOIN "Customer" c ON c.id=m."customerId" AND c."gymId"=m."gymId"
   WHERE m."gymId"=${gym.id} AND m.status='ACTIVE'
     AND m."startDate"<=${start}::date AND m."endDate">=${start}::date AND m."endDate"<=${end}::date
     AND c."isActive"=true AND c."communicationConsent"=true AND c.whatsapp<>''
     AND regexp_replace(c.whatsapp,'[[:space:]()+-]','','g') ~ '^[0-9]{8}$|^[1-9][0-9]{8,14}$'
     AND EXISTS(SELECT 1 FROM "Payment" p WHERE p."gymId"=m."gymId" AND p."membershipId"=m.id AND p.status='CONFIRMED')
     AND NOT EXISTS(SELECT 1 FROM "Membership" newer WHERE newer."gymId"=m."gymId" AND newer."customerId"=m."customerId" AND newer.status='ACTIVE' AND newer."endDate">m."endDate")
     AND NOT EXISTS(SELECT 1 FROM "OfficialMessage" sent WHERE sent."scheduleKey"='membership-v1:'||m.id||':'||m."endDate"::text)
   ORDER BY m."endDate",m.id LIMIT 500
  `;
    const queued = [] as Array<{
      id: string;
      gymId: string;
      actorId: null;
      customerId: string;
      membershipId: string;
      requestKey: string;
      source: "MEMBERSHIP_REMINDER";
      reminderDate: Date;
      scheduleKey: string;
      phone: string;
      phoneId: string;
      template: string;
      language: string;
      parameters: string[];
    }>;
    let skippedInvalidPhone = 0;
    for (const membership of memberships) {
      let phone: string;
      try {
        phone = whatsappNumber(membership.whatsapp);
      } catch {
        skippedInvalidPhone++;
        continue;
      }
      const reminderDate = new Date(`${membership.endDate}T00:00:00.000Z`);
      queued.push({
        id: randomUUID(),
        gymId: gym.id,
        actorId: null,
        customerId: membership.customerId,
        membershipId: membership.id,
        requestKey: randomUUID(),
        source: "MEMBERSHIP_REMINDER",
        reminderDate,
        scheduleKey: `membership-v1:${membership.id}:${membership.endDate}`,
        phone,
        phoneId: config.phoneId,
        template: reminder.template,
        language: reminder.language,
        parameters: [membership.firstName, membership.endDate.split("-").reverse().join("/"), membership.planName],
      });
    }
    if (queued.length) {
      await tx.officialMessage.createMany({ data: queued });
      await tx.auditLog.createMany({
        data: queued.map((message) => ({
          gymId: gym.id,
          actorId: null,
          action: "MEMBERSHIP_REMINDER_QUEUED",
          entity: "OfficialMessage",
          entityId: message.id,
        })),
      });
    }
    return { disabled: false, queued: queued.length, skippedInvalidPhone };
  });
}
const statusRank: Record<string, number> = { FAILED: 1, SENT: 2, DELIVERED: 3, READ: 4 };
export async function reconcileReceipt(phoneId: string, providerId: string) {
  const db = getDb();
  const receipts = await db.whatsAppReceipt.findMany({ where: { phoneId, providerId } });
  const strongest = receipts.sort((a, b) => statusRank[b.status] - statusRank[a.status])[0];
  if (!strongest) return;
  await db.officialMessage.updateMany({
    where: {
      phoneId,
      providerId,
      status: {
        in: [
          "SENDING",
          "SUBMITTED",
          "UNKNOWN",
          ...Object.keys(statusRank).filter((s) => statusRank[s] < statusRank[strongest.status]),
        ],
      },
    },
    data: { status: strongest.status },
  });
}
export async function receiveWhatsApp(raw: string, signature: string) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !/^sha256=[a-f0-9]{64}$/.test(signature)) throw new AppError("SIGNATURE", "Firma inválida.", 401);
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex")))
    throw new AppError("SIGNATURE", "Firma inválida.", 401);
  const payload = z
    .object({
      object: z.literal("whatsapp_business_account"),
      entry: z
        .array(
          z.object({
            changes: z
              .array(
                z.object({
                  value: z.object({
                    metadata: z.object({ phone_number_id: z.string().max(80) }).optional(),
                    statuses: z
                      .array(
                        z.object({
                          id: z.string().max(512),
                          status: z.string().max(40),
                          timestamp: z.string().regex(/^\d{1,12}$/),
                        }),
                      )
                      .max(100)
                      .optional(),
                  }),
                }),
              )
              .max(100),
          }),
        )
        .max(100),
    })
    .parse(JSON.parse(raw));
  const db = getDb();
  for (const entry of payload.entry)
    for (const change of entry.changes)
      for (const s of change.value.statuses ?? []) {
        // Un estado nuevo del proveedor se ignora: rechazar el lote haría que Meta lo reintente sin fin y se perderían los demás.
        const phoneId = change.value.metadata?.phone_number_id;
        if (!phoneId || !(s.status.toUpperCase() in statusRank)) continue;
        const id = createHash("sha256").update(`${phoneId}\0${s.id}\0${s.status}\0${s.timestamp}`).digest("hex");
        await db.whatsAppReceipt.upsert({
          where: { id },
          update: {},
          create: {
            id,
            phoneId,
            providerId: s.id,
            status: s.status.toUpperCase(),
            occurredAt: new Date(Number(s.timestamp) * 1000),
          },
        });
        await reconcileReceipt(phoneId, s.id);
      }
}
/** Explicit operator switch; tests inject a local transport, never contact Meta. */
export async function dispatchOfficialMessages(slug: string, transport: typeof fetch = fetch) {
  if (process.env.WHATSAPP_SEND_ENABLED !== "true") return { disabled: true, processed: 0 };
  const config = whatsappConfig(slug),
    db = getDb();
  const gym = await db.gym.findFirst({
    where: { slug, isActive: true, OR: [{ licenseUntil: null }, { licenseUntil: { gt: new Date() } }] },
    select: { id: true, slug: true },
  });
  if (!gym) throw new AppError("GYM", "Gimnasio no disponible.", 400);
  const reminder = reminderTemplate(config),
    automaticEnabled = process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED === "true" && !!reminder;
  await db.officialMessage.updateMany({
    where: { gymId: gym.id, status: "SENDING", attemptedAt: { lt: new Date(Date.now() - 5 * 60000) } },
    data: { status: "UNKNOWN" },
  });
  const jobs = await db.officialMessage.findMany({
    where: {
      gymId: gym.id,
      status: "QUEUED",
      source: { in: automaticEnabled ? ["MANUAL", "MEMBERSHIP_REMINDER", "QR_WELCOME"] : ["MANUAL", "QR_WELCOME"] },
      attempts: { lt: 3 },
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
    },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  let processed = 0;
  for (const job of jobs) {
    const claimed = await db.$transaction(async (tx) => {
      await lockGym(tx, gym.id);
      const customer = await tx.customer.findFirst({
        where: { id: job.customerId, gymId: gym.id, isActive: true, communicationConsent: true },
      });
      let currentPhone = "";
      try {
        if (customer?.whatsapp) currentPhone = whatsappNumber(customer.whatsapp);
      } catch {
        // Número inválido: queda sin teléfono y el trabajo se descarta más abajo por no poder enviarse.
      }
      let validReminder =
        job.source === "MANUAL" ||
        (job.source === "QR_WELCOME" && !!customer?.qrToken && customer.qrVersion === job.qrVersion);
      if (
        job.source === "MEMBERSHIP_REMINDER" &&
        automaticEnabled &&
        reminder &&
        job.membershipId &&
        job.reminderDate &&
        job.template === reminder.template &&
        job.language === reminder.language
      ) {
        const today = todayGuatemala(),
          reminderDay = job.reminderDate.toISOString().slice(0, 10),
          lastEligibleDay = addDays(today, reminder.daysBefore);
        const currentMembership =
          reminderDay >= today && reminderDay <= lastEligibleDay
            ? await tx.membership.findFirst({
                where: {
                  id: job.membershipId,
                  gymId: gym.id,
                  customerId: job.customerId,
                  status: "ACTIVE",
                  startDate: { lte: new Date(`${today}T00:00:00.000Z`) },
                  endDate: job.reminderDate,
                  payments: { some: { status: "CONFIRMED" } },
                },
                select: { id: true },
              })
            : null;
        const renewed = currentMembership
          ? await tx.membership.findFirst({
              where: { gymId: gym.id, customerId: job.customerId, status: "ACTIVE", endDate: { gt: job.reminderDate } },
              select: { id: true },
            })
          : null;
        validReminder = !!currentMembership && !renewed;
      }
      if (!customer || currentPhone !== job.phone || job.phoneId !== config.phoneId || !validReminder) {
        await tx.officialMessage.updateMany({
          where: {
            id: job.id,
            gymId: gym.id,
            status: "QUEUED",
            attempts: job.attempts,
            OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
          },
          data: { status: "CANCELLED" },
        });
        return false;
      }
      return (
        (
          await tx.officialMessage.updateMany({
            where: {
              id: job.id,
              gymId: gym.id,
              status: "QUEUED",
              attempts: job.attempts,
              OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
            },
            data: { status: "SENDING", attemptedAt: new Date(), attempts: { increment: 1 }, nextAttemptAt: null },
          })
        ).count === 1
      );
    });
    if (!claimed) continue;
    processed++;
    const attempts = job.attempts + 1;
    if (job.source === "QR_WELCOME") {
      const providerId = await dispatchQrMessage({ ...job, attempts }, config, transport);
      if (providerId) await reconcileReceipt(job.phoneId, providerId);
      continue;
    }
    // Antes de contactar al proveedor: una plantilla que ya no coincide o una variable vacía no se envía.
    const parameters = z.array(z.string().trim().min(1)).safeParse(job.parameters);
    if (
      !parameters.success ||
      !config.templates.some(
        (t) => t.name === job.template && t.language === job.language && t.parameters === parameters.data.length,
      )
    ) {
      await db.officialMessage.updateMany({ where: { id: job.id, status: "SENDING" }, data: { status: "FAILED" } });
      continue;
    }
    try {
      const response = await sendTemplate(
        config,
        { to: job.phone, template: job.template, language: job.language, parameters: parameters.data },
        transport,
        job.requestKey,
      );
      if (!response.ok) {
        // 429: el proveedor no lo aceptó; se reintenta con espera hasta tres intentos. 5xx queda desconocido (pudo salir).
        const retry = response.status === 429 && attempts < 3;
        await db.officialMessage.update({
          where: { id: job.id },
          data: retry
            ? { status: "QUEUED", nextAttemptAt: new Date(Date.now() + attempts * 60000) }
            : { status: response.status >= 500 ? "UNKNOWN" : "FAILED" },
        });
        continue;
      }
      const providerId = await messageId(config, response);
      await db.officialMessage.update({ where: { id: job.id }, data: { status: "SUBMITTED", providerId } });
      await reconcileReceipt(job.phoneId, providerId);
    } catch {
      await db.officialMessage.updateMany({ where: { id: job.id, status: "SENDING" }, data: { status: "UNKNOWN" } });
    }
  }
  return { disabled: false, processed };
}

/** Pantalla de WhatsApp oficial: últimos 50 envíos y, si el gimnasio tiene configuración, socios con consentimiento. */
export async function getOfficialMessagesBoard(ctx: AuthContext, configured: boolean) {
  assertAdmin(ctx, "Solo administración revisa la mensajería oficial.");
  const db = getDb();
  const messages = await db.officialMessage.findMany({
    where: { gymId: ctx.gym.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, template: true, source: true, reminderDate: true, status: true, createdAt: true },
  });
  const customers = configured
    ? await db.customer.findMany({
        where: { gymId: ctx.gym.id, isActive: true, communicationConsent: true, whatsapp: { not: "" } },
        select: { id: true, firstName: true, lastName: true, code: true },
        orderBy: { lastName: "asc" },
        take: 100,
      })
    : [];
  return { messages, customers };
}
