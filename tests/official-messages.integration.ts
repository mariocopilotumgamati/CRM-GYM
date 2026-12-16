import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
test("official WhatsApp: disabled send, durable idempotency, consent and authenticated states", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { queueOfficialMessage, dispatchOfficialMessages, enqueueMembershipReminders, receiveWhatsApp } =
    await import("../src/services/official-messages");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Official message test" } });
  const user = await db.user.create({
    data: { gymId: gym.id, name: "Test", email: "test@example.test", role: "ADMIN", passwordHash: "disabled" },
  });
  const ctx = { gym, user, sessionId: "test" };
  const customer = await db.customer.create({
    data: {
      gymId: gym.id,
      code: randomUUID().slice(0, 20),
      firstName: "Test",
      lastName: "Message",
      phone: "55555555",
      whatsapp: "55555555",
      communicationConsent: true,
    },
  });
  process.env.WHATSAPP_CONFIG_JSON = JSON.stringify({
    [gym.slug]: {
      phoneId: "123",
      token: randomBytes(32).toString("hex"),
      version: "v26.0",
      templates: [
        { name: "reminder", language: "es", parameters: 0 },
        { name: "membership_due", language: "es", parameters: 3 },
      ],
      membershipReminder: { template: "membership_due", language: "es", daysBefore: 3 },
    },
  });
  process.env.WHATSAPP_APP_SECRET = randomBytes(32).toString("hex");
  process.env.WHATSAPP_SEND_ENABLED = "false";
  process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED = "false";
  const input = {
    customerId: customer.id,
    template: "reminder",
    language: "es",
    parameters: [],
    requestKey: randomUUID(),
  };
  const [a, b] = await Promise.all([queueOfficialMessage(ctx, input), queueOfficialMessage(ctx, input)]);
  assert.equal(a, b);
  await assert.rejects(queueOfficialMessage({ ...ctx, user: { ...user, role: "STAFF" } }, input), {
    code: "FORBIDDEN",
  });
  let calls = 0;
  const provider = "wamid.test";
  const webhook = (status: string) =>
    JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "123" },
                statuses: [{ id: provider, status, timestamp: "1700000000" }],
              },
            },
          ],
        },
      ],
    });
  const sign = (raw: string) =>
    `sha256=${createHmac("sha256", process.env.WHATSAPP_APP_SECRET!).update(raw).digest("hex")}`;
  const transport: typeof fetch = async () => {
    calls++;
    const raw = webhook("read");
    await receiveWhatsApp(raw, sign(raw));
    return Response.json({ messages: [{ id: provider }] });
  };
  assert.equal((await dispatchOfficialMessages(gym.slug, transport)).disabled, true);
  assert.equal(calls, 0);
  process.env.WHATSAPP_SEND_ENABLED = "true";
  await Promise.all([dispatchOfficialMessages(gym.slug, transport), dispatchOfficialMessages(gym.slug, transport)]);
  assert.equal(calls, 1);
  assert.equal((await db.officialMessage.findUniqueOrThrow({ where: { id: a } })).status, "READ");
  const raw = webhook("sent");
  await assert.rejects(receiveWhatsApp(raw, "sha256=" + "0".repeat(64)));
  await receiveWhatsApp(raw, sign(raw));
  await receiveWhatsApp(raw, sign(raw));
  assert.equal((await db.officialMessage.findUniqueOrThrow({ where: { id: a } })).status, "READ");
  const cancelled = await queueOfficialMessage(ctx, { ...input, requestKey: randomUUID() });
  await db.customer.update({ where: { id: customer.id }, data: { communicationConsent: false } });
  await dispatchOfficialMessages(gym.slug, transport);
  assert.equal(calls, 1);
  assert.equal((await db.officialMessage.findUniqueOrThrow({ where: { id: cancelled } })).status, "CANCELLED");
  await db.customer.update({ where: { id: customer.id }, data: { communicationConsent: true } });
  const unknown = await queueOfficialMessage(ctx, { ...input, requestKey: randomUUID() });
  await dispatchOfficialMessages(gym.slug, async () => {
    throw Error("isolated timeout");
  });
  await dispatchOfficialMessages(gym.slug, transport);
  assert.equal(calls, 1);
  assert.equal((await db.officialMessage.findUniqueOrThrow({ where: { id: unknown } })).status, "UNKNOWN");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const today = todayGuatemala(),
    dateAfter = (days: number) => new Date(new Date(`${today}T00:00:00.000Z`).getTime() + days * 86400000);
  const plan = await db.membershipPlan.create({
    data: { gymId: gym.id, name: "Monthly", price: "30.00", durationDays: 30 },
  });
  async function addDueMember(code: string, days: number, consent = true, status: "ACTIVE" | "PENDING" = "ACTIVE") {
    const member = await db.customer.create({
      data: {
        gymId: gym.id,
        code,
        firstName: code,
        lastName: "Member",
        phone: "55555555",
        whatsapp: "55555555",
        communicationConsent: consent,
      },
    });
    const membership = await db.membership.create({
      data: {
        gymId: gym.id,
        customerId: member.id,
        planId: plan.id,
        planName: plan.name,
        startDate: dateAfter(-30),
        endDate: dateAfter(days),
        appliedPrice: "30.00",
        status,
        requestKey: randomUUID(),
      },
    });
    if (status === "ACTIVE")
      await db.payment.create({
        data: {
          gymId: gym.id,
          membershipId: membership.id,
          amount: "30.00",
          method: "CASH",
          status: "CONFIRMED",
          recordedById: user.id,
          decidedById: user.id,
          decidedAt: new Date(),
          requestKey: randomUUID(),
        },
      });
    return { member, membership };
  }
  const valid = await addDueMember("AUTO-VALID", 2),
    revoked = await addDueMember("AUTO-REVOKED", 1);
  await addDueMember("AUTO-OPT-OUT", 1, false);
  await addDueMember("AUTO-FAR", 5);
  await addDueMember("AUTO-PENDING", 1, true, "PENDING");
  const renewed = await addDueMember("AUTO-RENEWED", 2);
  const future = await db.membership.create({
    data: {
      gymId: gym.id,
      customerId: renewed.member.id,
      planId: plan.id,
      planName: plan.name,
      startDate: dateAfter(3),
      endDate: dateAfter(32),
      appliedPrice: "30.00",
      status: "ACTIVE",
      requestKey: randomUUID(),
    },
  });
  await db.payment.create({
    data: {
      gymId: gym.id,
      membershipId: future.id,
      amount: "30.00",
      method: "CASH",
      status: "CONFIRMED",
      recordedById: user.id,
      decidedById: user.id,
      decidedAt: new Date(),
      requestKey: randomUUID(),
    },
  });
  assert.equal((await enqueueMembershipReminders(gym.slug, today)).disabled, true);
  process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED = "true";
  const [scheduledA, scheduledB] = await Promise.all([
    enqueueMembershipReminders(gym.slug, today),
    enqueueMembershipReminders(gym.slug, today),
  ]);
  assert.equal(scheduledA.queued + scheduledB.queued, 2);
  assert.equal(scheduledA.skippedInvalidPhone + scheduledB.skippedInvalidPhone, 0);
  const scheduled = await db.officialMessage.findMany({
    where: { source: "MEMBERSHIP_REMINDER" },
    orderBy: { customerId: "asc" },
  });
  assert.equal(scheduled.length, 2);
  assert.ok(
    scheduled.every(
      (message) => message.actorId === null && message.membershipId !== null && message.scheduleKey !== null,
    ),
  );
  assert.ok(scheduled.some((message) => message.membershipId === valid.membership.id));
  assert.ok(scheduled.some((message) => message.membershipId === revoked.membership.id));
  const validReminder = scheduled.find((message) => message.membershipId === valid.membership.id);
  assert.ok(validReminder);
  assert.equal(validReminder.template, "membership_due");
  assert.deepEqual(validReminder.parameters, [
    valid.member.firstName,
    dateAfter(2).toISOString().slice(0, 10).split("-").reverse().join("/"),
    "Monthly",
  ]);
  assert.equal(validReminder.reminderDate?.toISOString().slice(0, 10), dateAfter(2).toISOString().slice(0, 10));
  assert.equal(await db.auditLog.count({ where: { gymId: gym.id, action: "MEMBERSHIP_REMINDER_QUEUED" } }), 2);
  await db.customer.update({ where: { id: revoked.member.id }, data: { communicationConsent: false } });
  process.env.WHATSAPP_SEND_ENABLED = "false";
  assert.equal(
    (
      await dispatchOfficialMessages(gym.slug, async () => {
        throw Error("must remain disabled");
      })
    ).disabled,
    true,
  );
  let automaticCalls = 0;
  process.env.WHATSAPP_SEND_ENABLED = "true";
  const automaticTransport: typeof fetch = async () => {
    automaticCalls++;
    return Response.json({ messages: [{ id: `wamid.automatic.${automaticCalls}` }] });
  };
  const dispatched = await dispatchOfficialMessages(gym.slug, automaticTransport);
  assert.equal(dispatched.processed, 1);
  assert.equal(automaticCalls, 1);
  assert.equal(await db.officialMessage.count({ where: { source: "MEMBERSHIP_REMINDER", status: "SUBMITTED" } }), 1);
  assert.equal(await db.officialMessage.count({ where: { source: "MEMBERSHIP_REMINDER", status: "CANCELLED" } }), 1);
  assert.equal((await enqueueMembershipReminders(gym.slug, today)).queued, 0);
  // Lote B: variables vacías o en número distinto se rechazan al encolar, con mensaje claro.
  const manual = (parameters: string[]) => ({
    customerId: customer.id,
    template: "membership_due",
    language: "es",
    parameters,
    requestKey: randomUUID(),
  });
  await assert.rejects(queueOfficialMessage(ctx, manual(["Ana", "", "Mensual"])), {
    code: "TEMPLATE_PARAMETERS",
    message: /variable 2 está vacía/,
  });
  await assert.rejects(queueOfficialMessage(ctx, manual(["Ana"])), {
    code: "TEMPLATE_PARAMETERS",
    message: /requiere 3 variables/,
  });
  // Un trabajo guardado antes de la regla con una variable vacía falla sin contactar al proveedor.
  const old = await queueOfficialMessage(ctx, manual(["Ana", "15/12/2026", "Mensual"]));
  await db.officialMessage.update({ where: { id: old }, data: { parameters: ["Ana", "", "Mensual"] } });
  let providerCalls = 0;
  await dispatchOfficialMessages(gym.slug, async () => {
    providerCalls++;
    return Response.json({ messages: [{ id: "wamid.never" }] });
  });
  assert.equal(providerCalls, 0);
  assert.equal((await db.officialMessage.findUniqueOrThrow({ where: { id: old } })).status, "FAILED");
  // 429: no aceptado por el proveedor; vuelve a la cola con espera y se detiene al tercer intento.
  const limited = await queueOfficialMessage(ctx, manual(["Ana", "15/12/2026", "Mensual"]));
  let limitedCalls = 0;
  const tooMany: typeof fetch = async () => {
    limitedCalls++;
    return new Response(null, { status: 429 });
  };
  await dispatchOfficialMessages(gym.slug, tooMany);
  let row = await db.officialMessage.findUniqueOrThrow({ where: { id: limited } });
  assert.equal(row.status, "QUEUED");
  assert.equal(row.attempts, 1);
  assert.ok(row.nextAttemptAt && row.nextAttemptAt.getTime() > Date.now());
  await dispatchOfficialMessages(gym.slug, tooMany);
  assert.equal(limitedCalls, 1, "respeta la espera");
  for (const attempt of [2, 3]) {
    await db.officialMessage.update({ where: { id: limited }, data: { nextAttemptAt: new Date(0) } });
    await dispatchOfficialMessages(gym.slug, tooMany);
    row = await db.officialMessage.findUniqueOrThrow({ where: { id: limited } });
    assert.equal(row.attempts, attempt);
  }
  assert.equal(row.status, "FAILED");
  assert.equal(limitedCalls, 3);
  // Webhook: un estado desconocido se ignora sin rechazar los demás del mismo lote.
  const other = `wamid.${randomUUID()}`;
  const mixed = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "123" },
              statuses: [
                { id: other, status: "deleted", timestamp: "1700000001" },
                { id: other, status: "delivered", timestamp: "1700000002" },
              ],
            },
          },
        ],
      },
    ],
  });
  await receiveWhatsApp(mixed, sign(mixed));
  assert.deepEqual(
    (await db.whatsAppReceipt.findMany({ where: { providerId: other } })).map((r) => r.status),
    ["DELIVERED"],
  );
  delete process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED;
  delete process.env.WHATSAPP_SEND_ENABLED;
  delete process.env.WHATSAPP_CONFIG_JSON;
  delete process.env.WHATSAPP_APP_SECRET;
});
