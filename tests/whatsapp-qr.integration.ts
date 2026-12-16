import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHmac } from "node:crypto";
import sharp from "sharp";
import jsQR from "jsqr";

test("WhatsApp QR: automatic outbox, private media, bounded retries and manual fallback", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const realNetwork = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Network forbidden in tests");
  });
  const errors = t.mock.method(console, "error", () => {});
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  const { saveCustomer, requestMembership } = await import("../src/services/customers");
  const { recordPayment, decidePayment } = await import("../src/services/payments");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const { enqueuePaidQr, resendCustomerQr } = await import("../src/services/whatsapp-qr");
  const { dispatchOfficialMessages, receiveWhatsApp, queueOfficialMessage } =
    await import("../src/services/official-messages");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated QR WhatsApp" } });
  const user = await db.user.create({
    data: { gymId: gym.id, name: "Reception", email: "test@example.test", role: "STAFF", passwordHash: "disabled" },
  });
  const ctx = { gym, user, sessionId: "test" };
  await db.cashShift.create({ data: { gymId: gym.id, actorId: user.id, opening: "0.00", requestKey: randomUUID() } });
  const plan = await db.membershipPlan.create({
    data: { gymId: gym.id, name: "Mensual", durationDays: 30, price: "100.00" },
  });
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
  const day = (offset: number) =>
    new Date(new Date(`${todayGuatemala()}T00:00:00Z`).getTime() + offset * 86400000).toISOString().slice(0, 10);
  const request = (customerId: string, startDate = day(0)) =>
    requestMembership(ctx, { customerId, planId: plan.id, startDate, requestKey: randomUUID() });
  const pay = (membershipId: string, method: "CASH" | "TRANSFER" = "CASH") =>
    recordPayment(
      ctx,
      { membershipId, method, reference: method === "CASH" ? "" : "REF-1", requestKey: randomUUID() },
      method === "CASH" ? undefined : { bytes: png, mimeType: "image/png" },
    );
  const jobs = (customerId: string) =>
    db.officialMessage.findMany({ where: { gymId: gym.id, customerId }, orderBy: { createdAt: "asc" } });
  const token = randomBytes(32).toString("hex"),
    secret = randomBytes(32).toString("hex");
  const configuration = JSON.stringify({
    [gym.slug]: {
      phoneId: "123",
      token,
      version: "v26.0",
      templates: [
        { name: "welcome_qr", language: "es", parameters: 1, header: "IMAGE" },
        { name: "reentry_qr", language: "es", parameters: 1, header: "IMAGE" },
      ],
      qrWelcome: { template: "welcome_qr", language: "es" },
      qrReentry: { template: "reentry_qr", language: "es" },
    },
  });
  const names = [
    "APP_URL",
    "WHATSAPP_CONFIG_JSON",
    "WHATSAPP_SEND_ENABLED",
    "WHATSAPP_AUTOMATIC_REMINDERS_ENABLED",
    "WHATSAPP_APP_SECRET",
  ];
  const previous = names.map((name) => process.env[name]);
  t.after(async () => {
    for (const [i, name] of names.entries()) {
      if (previous[i] === undefined) delete process.env[name];
      else process.env[name] = previous[i];
    }
    await db.$disconnect();
  });
  process.env.WHATSAPP_CONFIG_JSON = configuration;
  process.env.WHATSAPP_APP_SECRET = secret;
  process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED = "false";
  process.env.WHATSAPP_SEND_ENABLED = "false";
  const input = (overrides = {}) => ({
    firstName: "Ana",
    middleName: "",
    lastName: randomUUID(),
    secondLastName: "",
    phone: "55555555",
    whatsapp: "55555555",
    birthDate: "",
    notes: "",
    communicationConsent: true,
    allowDuplicate: true,
    ...overrides,
  });
  async function make(overrides = {}) {
    const id = await saveCustomer(ctx, input(overrides));
    await pay(await request(id));
    const customer = await db.customer.findUniqueOrThrow({ where: { id } });
    const job = await db.officialMessage.findFirst({ where: { gymId: gym.id, customerId: id } });
    return { customer, job };
  }
  const get = (id: string) => db.officialMessage.findUniqueOrThrow({ where: { id } });
  const ready = (id: string) => db.officialMessage.update({ where: { id }, data: { nextAttemptAt: new Date(0) } });
  const stopPending = () =>
    db.officialMessage.updateMany({ where: { gymId: gym.id, status: "QUEUED" }, data: { status: "CANCELLED" } });
  const success: typeof fetch = async (endpoint) =>
    String(endpoint).endsWith("/media")
      ? Response.json({ id: "456" })
      : Response.json({ messages: [{ id: `wamid.${randomUUID()}` }] });

  await t.test(
    "first confirmed payment queues once; disabled, no consent and missing configuration preserve manual flow",
    async () => {
      const { customer, job } = await make();
      assert.ok(job);
      assert.equal(job.qrVersion, customer.qrVersion);
      assert.equal(job.source, "QR_WELCOME");
      assert.deepEqual(job.parameters, ["Ana"]);
      const paid = await db.membership.findFirstOrThrow({ where: { customerId: customer.id } });
      await db.$transaction((tx) => enqueuePaidQr(tx, ctx, paid.id));
      assert.equal(await db.officialMessage.count({ where: { customerId: customer.id } }), 1);
      assert.equal((await dispatchOfficialMessages(gym.slug, success)).disabled, true);
      assert.equal((await get(job.id)).attempts, 0);
      assert.equal((await make({ communicationConsent: false })).job, null);
      assert.equal((await make({ whatsapp: "" })).job, null);
      delete process.env.WHATSAPP_CONFIG_JSON;
      const manual = await make();
      assert.equal(manual.job, null);
      assert.ok(manual.customer.qrToken);
      assert.equal(
        await db.auditLog.count({
          where: { gymId: gym.id, entityId: manual.customer.id, action: "QR_MESSAGE_MANUAL_REQUIRED" },
        }),
        1,
      );
      process.env.WHATSAPP_CONFIG_JSON = configuration;
      await assert.rejects(
        queueOfficialMessage(
          { ...ctx, user: { ...user, role: "ADMIN" } },
          {
            customerId: customer.id,
            template: "welcome_qr",
            language: "es",
            parameters: ["Ana"],
            requestKey: randomUUID(),
          },
        ),
        { code: "TEMPLATE" },
      );
      await stopPending();
    },
  );
  await t.test(
    "registration and pending transfers send nothing; approval welcomes, return after expiry gets re-entry",
    async () => {
      const id = await saveCustomer(ctx, input());
      assert.equal((await jobs(id)).length, 0);
      const first = await request(id),
        transfer = await pay(first, "TRANSFER");
      assert.equal((await jobs(id)).length, 0);
      const admin = { ...ctx, user: { ...user, role: "ADMIN" as const } };
      await decidePayment(admin, { id: transfer, decision: "CONFIRMED" });
      await decidePayment(admin, { id: transfer, decision: "CONFIRMED" });
      assert.deepEqual(
        (await jobs(id)).map((j) => j.template),
        ["welcome_qr"],
      );
      await pay(await request(id, day(30)));
      assert.equal((await jobs(id)).length, 1);
      await db.membership.updateMany({
        where: { customerId: id },
        data: { startDate: new Date(day(-90)), endDate: new Date(day(-61)) },
      });
      await db.membership.update({
        where: { id: first },
        data: { startDate: new Date(day(-60)), endDate: new Date(day(-31)) },
      });
      await pay(await request(id));
      assert.deepEqual(
        (await jobs(id)).map((j) => j.template),
        ["welcome_qr", "reentry_qr"],
      );
      await db.officialMessage.update({ where: { id: (await jobs(id))[0].id }, data: { status: "CANCELLED" } });
      const sent: string[] = [];
      process.env.WHATSAPP_SEND_ENABLED = "true";
      await dispatchOfficialMessages(gym.slug, async (endpoint, options) => {
        if (String(endpoint).endsWith("/media")) return Response.json({ id: "456" });
        sent.push(JSON.parse(String(options?.body)).template.name);
        return Response.json({ messages: [{ id: `wamid.${randomUUID()}` }] });
      });
      process.env.WHATSAPP_SEND_ENABLED = "false";
      assert.deepEqual(sent, ["reentry_qr"]);
      await stopPending();
    },
  );
  await t.test(
    "two workers upload one decodable PNG and send header media ID, with early signed webhook reconciliation",
    async () => {
      const { customer, job } = await make();
      assert.ok(job);
      let uploads = 0,
        sends = 0;
      const providerId = `wamid.${randomUUID()}`;
      const transport: typeof fetch = async (endpoint, options) => {
        assert.equal(String(endpoint).includes(customer.qrToken!), false);
        assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${token}`);
        if (String(endpoint).endsWith("/media")) {
          uploads++;
          const form = options?.body;
          assert.ok(form instanceof FormData);
          assert.equal(form.get("messaging_product"), "whatsapp");
          const png = form.get("file");
          assert.ok(png instanceof Blob);
          assert.equal(png.type, "image/png");
          const { data, info } = await sharp(Buffer.from(await png.arrayBuffer()))
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, `MG1:${customer.qrToken}`);
          return Response.json({ id: "456" });
        }
        sends++;
        const body = JSON.parse(String(options?.body));
        assert.deepEqual(body.template.components[0], {
          type: "header",
          parameters: [{ type: "image", image: { id: "456" } }],
        });
        assert.equal(JSON.stringify(body).includes(customer.qrToken!), false);
        assert.equal(JSON.stringify(body).includes('"link"'), false);
        const raw = JSON.stringify({
          object: "whatsapp_business_account",
          entry: [
            {
              changes: [
                {
                  value: {
                    metadata: { phone_number_id: "123" },
                    statuses: [{ id: providerId, status: "delivered", timestamp: "1700000000" }],
                  },
                },
              ],
            },
          ],
        });
        await receiveWhatsApp(raw, `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`);
        return Response.json({ messages: [{ id: providerId }] });
      };
      process.env.WHATSAPP_SEND_ENABLED = "true";
      await Promise.all([dispatchOfficialMessages(gym.slug, transport), dispatchOfficialMessages(gym.slug, transport)]);
      assert.equal(uploads, 1);
      assert.equal(sends, 1);
      assert.equal((await get(job.id)).status, "DELIVERED");
      const persisted = JSON.stringify(await get(job.id));
      assert.equal(persisted.includes(customer.qrToken!), false);
      const audit = JSON.stringify(await db.auditLog.findMany({ where: { gymId: gym.id } }));
      for (const value of [token, secret, customer.qrToken!]) assert.equal(audit.includes(value), false);
    },
  );
  await t.test("upload failures back off and stop after three attempts, without sending", async () => {
    const { job } = await make();
    assert.ok(job);
    let calls = 0;
    const failing: typeof fetch = async (endpoint) => {
      assert.ok(String(endpoint).endsWith("/media"));
      calls++;
      if (calls === 1) throw Error(token);
      return Response.json({ error: { message: token } }, { status: 503 });
    };
    for (let attempt = 1; attempt <= 3; attempt++) {
      await Promise.all([dispatchOfficialMessages(gym.slug, failing), dispatchOfficialMessages(gym.slug, failing)]);
      const current = await get(job.id);
      assert.equal(current.attempts, attempt);
      assert.equal(current.status, attempt < 3 ? "QUEUED" : "FAILED");
      if (attempt < 3) {
        assert.ok(current.nextAttemptAt);
        await dispatchOfficialMessages(gym.slug, failing);
        assert.equal(calls, attempt);
        await ready(job.id);
      }
    }
    await dispatchOfficialMessages(gym.slug, failing);
    assert.equal(calls, 3);
  });
  await t.test("429 retries reuse uploaded media; message timeouts/5xx stay UNKNOWN and never retry", async () => {
    const { job } = await make();
    assert.ok(job);
    let uploads = 0,
      sends = 0;
    const limited: typeof fetch = async (endpoint) => {
      if (String(endpoint).endsWith("/media")) {
        uploads++;
        return Response.json({ id: "789" });
      }
      sends++;
      return sends === 1
        ? new Response(null, { status: 429 })
        : Response.json({ messages: [{ id: `wamid.${randomUUID()}` }] });
    };
    await dispatchOfficialMessages(gym.slug, limited);
    await ready(job.id);
    await dispatchOfficialMessages(gym.slug, limited);
    assert.equal(uploads, 1);
    assert.equal(sends, 2);
    assert.equal((await get(job.id)).status, "SUBMITTED");
    for (const mode of ["timeout", "server"]) {
      const { customer, job: unknown } = await make();
      assert.ok(unknown);
      const uncertain: typeof fetch = async (endpoint) => {
        if (String(endpoint).endsWith("/media")) return Response.json({ id: "456" });
        if (mode === "timeout") throw Error(token);
        return new Response(null, { status: 500 });
      };
      await dispatchOfficialMessages(gym.slug, uncertain);
      assert.equal((await get(unknown.id)).status, "UNKNOWN");
      assert.equal((await dispatchOfficialMessages(gym.slug, success)).processed, 0);
      await assert.rejects(
        resendCustomerQr(ctx, {
          customerId: customer.id,
          qrVersion: customer.qrVersion,
          previousId: unknown.id,
          requestKey: randomUUID(),
        }),
        { code: "QR_PENDING" },
      );
    }
  });
  await t.test(
    "revoked consent, changed number, revoked/rotated QR cancel; revalidation runs after media upload",
    async () => {
      for (const patch of [
        { communicationConsent: false },
        { whatsapp: "55555556" },
        { qrToken: null, qrVersion: 2 },
        { qrToken: randomBytes(32).toString("base64url"), qrVersion: 2 },
        { isActive: false },
      ]) {
        const { customer, job } = await make();
        assert.ok(job);
        await db.customer.update({ where: { id: customer.id }, data: patch });
        await dispatchOfficialMessages(gym.slug, async () => {
          assert.fail("Provider must not be called");
        });
        assert.equal((await get(job.id)).status, "CANCELLED");
      }
      const { customer, job } = await make();
      assert.ok(job);
      let calls = 0;
      await dispatchOfficialMessages(gym.slug, async (endpoint) => {
        calls++;
        assert.ok(String(endpoint).endsWith("/media"));
        await db.customer.update({ where: { id: customer.id }, data: { communicationConsent: false } });
        return Response.json({ id: "456" });
      });
      assert.equal(calls, 1);
      assert.equal((await get(job.id)).status, "CANCELLED");
    },
  );
  await t.test(
    "resend is tenant scoped, Zod checked and deduplicates different clicks on same profile revision",
    async () => {
      const { customer, job } = await make();
      assert.ok(job);
      await db.officialMessage.update({ where: { id: job.id }, data: { status: "FAILED" } });
      const request = {
        customerId: customer.id,
        qrVersion: customer.qrVersion,
        previousId: job.id,
        requestKey: randomUUID(),
      };
      const [first, second] = await Promise.all([
        resendCustomerQr(ctx, request),
        resendCustomerQr(ctx, { ...request, requestKey: randomUUID() }),
      ]);
      assert.equal(first, second);
      assert.equal(await resendCustomerQr(ctx, request), first);
      await assert.rejects(resendCustomerQr(ctx, { ...request, customerId: "another" }), {
        code: "QR_MESSAGE_CONFLICT",
      });
      await assert.rejects(resendCustomerQr(ctx, { ...request, requestKey: "invalid" }));
      const otherGym = await db.gym.create({ data: { slug: randomUUID(), name: "Other tenant QR" } });
      await assert.rejects(resendCustomerQr({ ...ctx, gym: otherGym }, request), { code: "QR_MESSAGE_CONFLICT" });
      await assert.rejects(resendCustomerQr({ ...ctx, gym: otherGym }, { ...request, requestKey: randomUUID() }), {
        code: "CONSENT",
      });
      assert.equal(
        await db.auditLog.count({ where: { gymId: gym.id, entityId: first, action: "QR_MESSAGE_QUEUED" } }),
        1,
      );
      await stopPending();
    },
  );
  await t.test(
    "Zernio: one template request with a signed, expiring image link that never exposes the token",
    async () => {
      const { GET } = await import("../src/app/api/whatsapp/qr/[id]/route");
      const apiKey = randomBytes(32).toString("hex"),
        accountId = "a".repeat(24);
      process.env.WHATSAPP_CONFIG_JSON = JSON.stringify({
        [gym.slug]: { ...JSON.parse(configuration)[gym.slug], provider: "zernio", phoneId: accountId, token: apiKey },
      });
      process.env.APP_URL = "https://gym.example.test";
      const { customer, job } = await make();
      assert.ok(job);
      let link = "",
        calls = 0;
      const open = (url: string) => GET(new Request(url), { params: Promise.resolve({ id: job.id }) });
      await dispatchOfficialMessages(gym.slug, async (endpoint, options) => {
        calls++;
        assert.equal(String(endpoint), "https://zernio.com/api/v1/inbox/conversations");
        assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${apiKey}`);
        const body = JSON.parse(String(options?.body));
        link = body.headerMedia.link;
        assert.deepEqual(
          [body.accountId, body.participantId, body.templateName, body.templateParams],
          [accountId, job.phone, "welcome_qr", ["Ana"]],
        );
        for (const secretValue of [customer.qrToken!, apiKey])
          assert.equal(String(options?.body).includes(secretValue), false);
        const image = await open(link);
        assert.equal(image.status, 200);
        const { data, info } = await sharp(Buffer.from(await image.arrayBuffer()))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, `MG1:${customer.qrToken}`);
        return Response.json({ success: true, data: { messageId: `wamid.${randomUUID()}` } }, { status: 201 });
      });
      assert.equal(calls, 1);
      assert.equal((await get(job.id)).status, "SUBMITTED");
      assert.equal(
        (await open(link.replace(/signature=./, (m) => (m.endsWith("0") ? "signature=1" : "signature=0")))).status,
        404,
      );
      assert.equal((await open(link.replace(/expires=\d+/, "expires=1000000000000"))).status, 404);
      await db.customer.update({ where: { id: customer.id }, data: { communicationConsent: false } });
      assert.equal((await open(link)).status, 404);
      process.env.APP_URL = "http://localhost:3000";
      const local = await make();
      assert.ok(local.job);
      await dispatchOfficialMessages(gym.slug, async () => {
        assert.fail("No send without public HTTPS");
      });
      assert.notEqual((await get(local.job.id)).status, "SUBMITTED");
      await stopPending();
      process.env.WHATSAPP_CONFIG_JSON = configuration;
    },
  );
  await t.test("stale in-flight job is UNKNOWN; provider is never called without the switch", async () => {
    const { job } = await make();
    assert.ok(job);
    await db.officialMessage.update({
      where: { id: job.id },
      data: { status: "SENDING", attempts: 1, attemptedAt: new Date(0) },
    });
    await dispatchOfficialMessages(gym.slug, success);
    assert.equal((await get(job.id)).status, "UNKNOWN");
    process.env.WHATSAPP_SEND_ENABLED = "false";
    await make();
    let calls = 0;
    await dispatchOfficialMessages(gym.slug, async () => {
      calls++;
      return Response.json({});
    });
    assert.equal(calls, 0);
    assert.equal(realNetwork.mock.callCount(), 0);
    assert.equal(errors.mock.callCount(), 0);
  });
});
