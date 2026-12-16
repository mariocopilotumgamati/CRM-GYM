import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import { hashPassword } from "../src/lib/security/password";
import { hashSessionToken, createSessionToken } from "../src/lib/auth/tokens";
import { AppError } from "../src/lib/errors";

const testUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL: persisted authentication, tenant integrity and throttling", { skip: !testUrl }, async (t) => {
  const parsedUrl = new URL(testUrl!);
  assert.match(
    parsedUrl.pathname,
    /test/i,
    "TEST_DATABASE_URL debe apuntar a una base dedicada de pruebas (nombre con test).",
  );
  process.env.DATABASE_URL = testUrl;
  const { getDb } = await import("../src/lib/db");
  const { authenticate, revokeSession } = await import("../src/lib/auth/service");
  const { resolveSessionToken } = await import("../src/lib/auth/resolver");
  const { getDashboardData } = await import("../src/services/dashboard");
  const db = getDb();
  const suffix = randomBytes(6).toString("hex");
  const password = randomBytes(24).toString("base64url");
  const passwordHash = await hashPassword(password);
  const email = `integration-${suffix}@example.test`;
  const gyms = await Promise.all([
    db.gym.create({ data: { slug: `test-a-${suffix}`, name: "Integration Gym A" } }),
    db.gym.create({ data: { slug: `test-b-${suffix}`, name: "Integration Gym B" } }),
  ]);
  const gymA = gyms[0]!;
  const gymB = gyms[1]!;
  const admin = await db.user.create({
    data: { gymId: gymA.id, email, name: "Test Admin", role: "ADMIN", passwordHash },
  });
  const staff = await db.user.create({
    data: { gymId: gymB.id, email, name: "Test Staff", role: "STAFF", passwordHash },
  });
  const localStaffEmail = `local-staff-${suffix}@example.test`;
  const localStaff = await db.user.create({
    data: { gymId: gymA.id, email: localStaffEmail, name: "Local Staff", role: "STAFF", passwordHash },
  });
  const attemptKeys = gyms.map((gym) => createHash("sha256").update(`${gym.slug}\0${email}`).digest("hex"));
  attemptKeys.push(createHash("sha256").update(`${gymA.slug}\0${localStaffEmail}`).digest("hex"));

  try {
    await t.test("assisted messages enforce consent, ownership and truthful states", async () => {
      const { randomUUID } = await import("node:crypto");
      const { prepareMessage, messageLink, updateMessage, saveContacts } = await import("../src/services/messages");
      const ctx = {
        sessionId: "test",
        gym: { id: gymA.id, name: gymA.name, slug: gymA.slug },
        user: { id: admin.id, name: admin.name, email: admin.email, role: "ADMIN" as const },
      };
      const clerk = {
        ...ctx,
        user: { id: localStaff.id, name: localStaff.name, email: localStaff.email, role: "STAFF" as const },
      };
      const foreign = { ...ctx, gym: { ...ctx.gym, id: gymB.id } };
      const c = await db.customer.create({
        data: {
          gymId: gymA.id,
          code: "WA",
          firstName: "Message",
          lastName: "Fixture",
          phone: "55551234",
          whatsapp: "55551234",
        },
      });
      const input = { customerId: c.id, body: "Hola & gracias", requestKey: randomUUID() };
      await assert.rejects(prepareMessage(clerk, input));
      await db.customer.update({ where: { id: c.id }, data: { communicationConsent: true } });
      await assert.rejects(prepareMessage(foreign, input));
      const ids = await Promise.all([prepareMessage(clerk, input), prepareMessage(clerk, input)]);
      assert.equal(ids[0], ids[1]);
      assert.equal((await db.assistedMessage.findUniqueOrThrow({ where: { id: ids[0] } })).status, "PREPARED");
      assert.ok((await messageLink(clerk, ids[0])).startsWith("https://wa.me/50255551234?text="));
      await assert.rejects(messageLink(foreign, ids[0]));
      await assert.rejects(messageLink({ ...clerk, user: { ...clerk.user, id: admin.id } }, ids[0]));
      await db.customer.update({ where: { id: c.id }, data: { communicationConsent: false } });
      await assert.rejects(messageLink(clerk, ids[0]));
      await db.customer.update({ where: { id: c.id }, data: { communicationConsent: true, whatsapp: "55550000" } });
      await assert.rejects(messageLink(clerk, ids[0]));
      await updateMessage(clerk, { id: ids[0], status: "MANUAL_REPORTED", acknowledged: true });
      await updateMessage(clerk, { id: ids[0], status: "MANUAL_REPORTED", acknowledged: true });
      assert.equal(await db.auditLog.count({ where: { entityId: ids[0], action: "MESSAGE_MANUAL_REPORTED" } }), 1);
      await assert.rejects(messageLink(clerk, ids[0]));
      await assert.rejects(saveContacts(clerk, { whatsapp: "55551234", adminWhatsapp: "55551235", version: 1 }));
      await saveContacts(ctx, { whatsapp: "55551234", adminWhatsapp: "", version: 1 });
      await assert.rejects(saveContacts(ctx, { whatsapp: "55551234", adminWhatsapp: "", version: 1 }));
      await db.assistedMessage.deleteMany({ where: { gymId: gymA.id } });
      await db.customer.delete({ where: { id: c.id } });
      await db.auditLog.deleteMany({ where: { gymId: gymA.id } });
    });
    await t.test("cash shifts snapshot exact receipts and reports exclude pending transfers", async () => {
      const { randomUUID } = await import("node:crypto");
      const { openCash, closeCash } = await import("../src/services/cash");
      const { createSale, saveProduct, adjustStock } = await import("../src/services/inventory");
      const { recordPayment } = await import("../src/services/payments");
      const { getCommercialReport, reportRange } = await import("../src/services/reports");
      const { todayGuatemala } = await import("../src/lib/membership-rules");
      const ctx = {
        sessionId: "test",
        gym: { id: gymA.id, name: gymA.name, slug: gymA.slug },
        user: { id: admin.id, name: admin.name, email: admin.email, role: "ADMIN" as const },
      };
      const clerk = {
        ...ctx,
        user: { id: localStaff.id, name: localStaff.name, email: localStaff.email, role: "STAFF" as const },
      };
      const start = { opening: "100.10", requestKey: randomUUID() };
      const shifts = await Promise.all([openCash(clerk, start), openCash(clerk, start)]);
      assert.equal(shifts[0], shifts[1]);
      await assert.rejects(openCash(clerk, { ...start, requestKey: randomUUID() }));
      const productId = await saveProduct(ctx, {
        sku: "CASH",
        name: "Caja prueba",
        category: "Test",
        cost: "0.10",
        price: "0.30",
        minimumStock: 0,
        isActive: true,
      });
      await adjustStock(ctx, { productId, delta: 10, reason: "Stock para prueba aislada", requestKey: randomUUID() });
      await createSale(clerk, {
        received: true,
        requestKey: randomUUID(),
        items: [{ productId, quantity: 3, version: 2 }],
      });
      const customer = await db.customer.create({
        data: { gymId: gymA.id, code: "CASH", firstName: "Cash", lastName: "Test", phone: "55557799" },
      });
      const plan = await db.membershipPlan.create({
        data: { gymId: gymA.id, name: "Caja", price: "20.25", durationDays: 1 },
      });
      const member = await db.membership.create({
        data: {
          gymId: gymA.id,
          customerId: customer.id,
          planId: plan.id,
          planName: plan.name,
          startDate: new Date(todayGuatemala()),
          endDate: new Date(todayGuatemala()),
          appliedPrice: plan.price,
          status: "PENDING",
          requestKey: randomUUID(),
        },
      });
      await recordPayment(clerk, { membershipId: member.id, method: "CASH", requestKey: randomUUID(), reference: "" });
      await db.payment.create({
        data: {
          gymId: gymA.id,
          membershipId: member.id,
          amount: "99.00",
          method: "TRANSFER",
          status: "REJECTED",
          reference: "TEST",
          recordedById: admin.id,
          decidedById: admin.id,
          decidedAt: new Date(),
          rejectionReason: "Fixture rejected",
          requestKey: randomUUID(),
        },
      });
      const otherMember = await db.membership.create({
        data: {
          gymId: gymA.id,
          customerId: customer.id,
          planId: plan.id,
          planName: plan.name,
          startDate: new Date(todayGuatemala()),
          endDate: new Date(todayGuatemala()),
          appliedPrice: plan.price,
          status: "PENDING",
          requestKey: randomUUID(),
        },
      });
      await db.payment.create({
        data: {
          gymId: gymA.id,
          membershipId: otherMember.id,
          amount: "88.00",
          method: "TRANSFER",
          status: "PENDING",
          reference: "TEST-PENDING",
          recordedById: admin.id,
          requestKey: randomUUID(),
        },
      });
      await assert.rejects(closeCash(ctx, { id: shifts[0], counted: "121.25", note: "" }));
      await assert.rejects(closeCash(clerk, { id: shifts[0], counted: "120.00", note: "" }));
      await Promise.all([
        closeCash(clerk, { id: shifts[0], counted: "121.25", note: "" }),
        closeCash(clerk, { id: shifts[0], counted: "121.25", note: "" }),
      ]);
      const closed = await db.cashShift.findUniqueOrThrow({ where: { id: shifts[0] } });
      assert.equal(closed.expected?.toFixed(2), "121.25");
      assert.equal(closed.difference?.toFixed(2), "0.00");
      assert.equal(await db.auditLog.count({ where: { entityId: closed.id, action: "CASH_CLOSED" } }), 1);
      // P1‑9: con el turno cerrado ya no hay «efectivo sin turno»; la venta se rechaza sin tocar stock.
      await assert.rejects(
        createSale(clerk, {
          received: true,
          requestKey: randomUUID(),
          items: [{ productId, quantity: 1, version: 3 }],
        }),
        { code: "CASH_SHIFT_REQUIRED" },
      );
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: productId } })).stock, 7);
      assert.equal((await db.cashShift.findUniqueOrThrow({ where: { id: closed.id } })).expected?.toFixed(2), "121.25");
      const report = await getCommercialReport(ctx);
      assert.equal(report.total, "21.15");
      assert.equal(report.transfer, "0.00");
      assert.equal(report.unassigned, "0.00");
      assert.equal(report.pending, 1);
      assert.equal((await getCommercialReport(clerk)).pending, 0);
      assert.equal((await getCommercialReport({ ...ctx, gym: { ...ctx.gym, id: gymB.id } })).total, "0.00");
      assert.equal(reportRange("2026-11-24", "2026-11-24").gte.toISOString(), "2026-11-24T06:00:00.000Z");
      assert.throws(() => reportRange("2026-11-25", "2026-11-24"));
      await db.inventoryMovement.deleteMany({ where: { gymId: gymA.id } });
      await db.salePayment.deleteMany({ where: { gymId: gymA.id } });
      await db.saleItem.deleteMany({ where: { gymId: gymA.id } });
      await db.sale.deleteMany({ where: { gymId: gymA.id } });
      await db.product.deleteMany({ where: { gymId: gymA.id } });
      await db.payment.deleteMany({ where: { gymId: gymA.id } });
      await db.cashShift.deleteMany({ where: { gymId: gymA.id } });
      await db.membership.deleteMany({ where: { gymId: gymA.id } });
      await db.membershipPlan.deleteMany({ where: { gymId: gymA.id } });
      await db.customer.deleteMany({ where: { gymId: gymA.id } });
      await db.auditLog.deleteMany({ where: { gymId: gymA.id } });
    });
    await t.test("inventory sales are exact, atomic, tenant isolated and idempotent", async () => {
      const { saveProduct, adjustStock, createSale } = await import("../src/services/inventory");
      const { randomUUID } = await import("node:crypto");
      const ctx = {
        sessionId: "test",
        gym: { id: gymA.id, slug: gymA.slug, name: gymA.name },
        user: { id: admin.id, name: admin.name, email: admin.email, role: "ADMIN" as const },
      };
      const clerk = {
        ...ctx,
        user: { id: localStaff.id, name: localStaff.name, email: localStaff.email, role: "STAFF" as const },
      };
      const foreign = { ...ctx, gym: { id: gymB.id, slug: gymB.slug, name: gymB.name } };
      const product = {
        sku: "WATER",
        name: "Water",
        category: "Drinks",
        cost: "0.10",
        price: "0.30",
        minimumStock: 2,
        isActive: true,
      };
      await assert.rejects(saveProduct(clerk, product));
      const productId = await saveProduct(ctx, product);
      await assert.rejects(saveProduct(ctx, { ...product, sku: "BAD", price: "1.001" }));
      const adjustment = { productId, delta: 5, reason: "Initial stock received", requestKey: randomUUID() };
      await Promise.all([adjustStock(ctx, adjustment), adjustStock(ctx, adjustment)]);
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: productId } })).stock, 5);
      await assert.rejects(adjustStock(clerk, { ...adjustment, requestKey: randomUUID() }));
      await assert.rejects(adjustStock(foreign, { ...adjustment, requestKey: randomUUID() }));
      await assert.rejects(adjustStock(ctx, { ...adjustment, delta: -6, requestKey: randomUUID() }));
      const request = { received: true, requestKey: randomUUID(), items: [{ productId, quantity: 3, version: 2 }] };
      const shift = await db.cashShift.create({
        data: { gymId: gymA.id, actorId: localStaff.id, opening: "0.00", requestKey: randomUUID() },
      });
      await assert.rejects(createSale(foreign, request));
      await assert.rejects(createSale(clerk, { ...request, received: false }));
      const ids = await Promise.all([createSale(clerk, request), createSale(clerk, request)]);
      assert.equal(ids[0], ids[1]);
      const sale = await db.sale.findUniqueOrThrow({ where: { id: ids[0] }, include: { payment: true, items: true } });
      assert.equal(sale.total.toFixed(2), "0.90");
      assert.equal(sale.payment?.amount.toFixed(2), "0.90");
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: productId } })).stock, 2);
      assert.equal(await db.inventoryMovement.count({ where: { saleId: ids[0] } }), 1);
      await assert.rejects(createSale(clerk, { ...request, items: [{ productId, quantity: 1, version: 3 }] }));
      await assert.rejects(createSale(clerk, { ...request, requestKey: randomUUID() }));
      const remaining = { received: true, items: [{ productId, quantity: 2, version: 3 }] };
      const results = await Promise.allSettled([
        createSale(clerk, { ...remaining, requestKey: randomUUID() }),
        createSale(clerk, { ...remaining, requestKey: randomUUID() }),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: productId } })).stock, 0);
      await assert.rejects(db.product.update({ where: { id: productId }, data: { stock: -1 } }));
      await db.inventoryMovement.deleteMany({ where: { gymId: gymA.id } });
      await db.salePayment.deleteMany({ where: { gymId: gymA.id } });
      await db.cashShift.delete({ where: { id: shift.id } });
      await db.saleItem.deleteMany({ where: { gymId: gymA.id } });
      await db.sale.deleteMany({ where: { gymId: gymA.id } });
      await db.product.deleteMany({ where: { gymId: gymA.id } });
      await db.auditLog.deleteMany({ where: { gymId: gymA.id } });
    });
    await t.test("customers, exact plan prices, pending renewals, idempotency and permissions", async () => {
      const services = await import("../src/services/customers");
      const { randomUUID } = await import("node:crypto");
      const context = {
        sessionId: "test",
        gym: { id: gymA.id, slug: gymA.slug, name: gymA.name },
        user: { id: admin.id, name: admin.name, email: admin.email, role: "ADMIN" as const },
      };
      const staffContext = { ...context, user: { ...context.user, role: "STAFF" as const } };
      const otherContext = {
        ...context,
        gym: { id: gymB.id, slug: gymB.slug, name: gymB.name },
        user: { id: staff.id, name: staff.name, email: staff.email, role: "STAFF" as const },
      };
      const input = {
        firstName: "Ana",
        lastName: "Perez",
        middleName: "",
        secondLastName: "",
        phone: "55551234",
        whatsapp: "",
        birthDate: "2000-02-29",
        notes: "",
        communicationConsent: false,
        allowDuplicate: false,
      };
      const customerId = await services.saveCustomer(staffContext, input);
      await assert.rejects(services.saveCustomer(context, input));
      await services.saveCustomer(staffContext, { ...input, id: customerId, version: 1, notes: "Updated" });
      await assert.rejects(services.saveCustomer(staffContext, { ...input, id: customerId, version: 1 }));
      await assert.rejects(services.saveCustomer(otherContext, { ...input, id: customerId, version: 2 }));
      const planInput = { name: "Monthly", price: "123.45", durationDays: 30, isActive: true };
      await assert.rejects(services.savePlan(staffContext, planInput));
      const planId = await services.savePlan(context, planInput);
      const request = { customerId, planId, startDate: "2026-12-01", requestKey: randomUUID() };
      const membershipId = await services.requestMembership(staffContext, request);
      assert.equal(await services.requestMembership(staffContext, request), membershipId);
      await assert.rejects(services.requestMembership(otherContext, { ...request, requestKey: randomUUID() }));
      await assert.rejects(services.requestMembership(staffContext, { ...request, requestKey: randomUUID() }));
      const saved = await db.membership.findUniqueOrThrow({ where: { id: membershipId } });
      assert.equal(saved.status, "PENDING");
      assert.equal(saved.appliedPrice.toFixed(2), "123.45");
      assert.equal(saved.endDate.toISOString().slice(0, 10), "2026-12-30");
      await services.savePlan(context, { ...planInput, id: planId, version: 1, price: "200.00" });
      assert.equal(
        (await db.membership.findUniqueOrThrow({ where: { id: membershipId } })).appliedPrice.toFixed(2),
        "123.45",
      );
      await services.requestMembership(staffContext, { ...request, startDate: "2026-12-31", requestKey: randomUUID() });
      await assert.rejects(services.cancelMembership(staffContext, membershipId));
      await services.cancelMembership(context, membershipId);
      await assert.rejects(services.archiveCustomer(staffContext, customerId, 2));
      await services.archiveCustomer(context, customerId, 2);
      await assert.rejects(
        services.requestMembership(staffContext, { ...request, startDate: "2027-03-01", requestKey: randomUUID() }),
      );
      // Isolate this case from the existing activity assertions below.
      await db.auditLog.deleteMany({ where: { gymId: gymA.id } });
    });
    await t.test("QR revocation, membership validation, concurrent deduplication and audited exceptions", async () => {
      const { randomUUID } = await import("node:crypto");
      const { saveCustomer } = await import("../src/services/customers");
      const { registerAccess, changeQr, changeCardCredential } = await import("../src/services/access");
      const { todayGuatemala } = await import("../src/lib/membership-rules");
      const context = {
        sessionId: "test",
        gym: { id: gymA.id, slug: gymA.slug, name: gymA.name },
        user: { id: admin.id, name: admin.name, email: admin.email, role: "ADMIN" as const },
      };
      const staffContext = {
        ...context,
        user: { id: localStaff.id, name: localStaff.name, email: localStaff.email, role: "STAFF" as const },
      };
      const foreign = { ...context, gym: { id: gymB.id, slug: gymB.slug, name: gymB.name } };
      const customerId = await saveCustomer(staffContext, {
        firstName: "QR",
        lastName: "Fixture",
        middleName: "",
        secondLastName: "",
        phone: "55557777",
        whatsapp: "",
        birthDate: "",
        notes: "",
        communicationConsent: false,
        allowDuplicate: false,
      });
      const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
      const payload = `MG1:${customer.qrToken}`;
      const input = () => ({ source: "QR", value: payload, requestKey: randomUUID() });
      assert.equal((await registerAccess(staffContext, input())).allowed, false);
      await assert.rejects(registerAccess(foreign, input()));
      await assert.rejects(
        db.customer.create({
          data: {
            gymId: gymB.id,
            code: "DUPLICATE",
            firstName: "Test",
            lastName: "Test",
            phone: "55550000",
            qrToken: customer.qrToken,
          },
        }),
      );
      const plan = await db.membershipPlan.findFirstOrThrow({ where: { gymId: gymA.id } });
      const today = new Date(`${todayGuatemala()}T00:00:00Z`);
      // ACTIVE is fixture data only; production activation remains tied to future confirmed payments.
      const membership = await db.membership.create({
        data: {
          gymId: gymA.id,
          customerId,
          planId: plan.id,
          planName: plan.name,
          appliedPrice: plan.price,
          startDate: today,
          endDate: today,
          status: "PENDING",
          requestKey: randomUUID(),
        },
      });
      assert.equal((await registerAccess(staffContext, input())).allowed, false);
      assert.equal(await db.attendance.count({ where: { customerId } }), 0);
      await db.membership.update({ where: { id: membership.id }, data: { status: "ACTIVE" } });
      const requests = [input(), input(), input()];
      const results = await Promise.all(requests.map((request) => registerAccess(staffContext, request)));
      assert.ok(results.every((result) => result.allowed));
      assert.equal(results.filter((result) => !result.duplicate).length, 1);
      assert.equal(results[0].membership?.daysRemaining, 1);
      assert.equal(await db.attendance.count({ where: { customerId } }), 1);
      assert.equal((await registerAccess(staffContext, requests[0])).duplicate, true);
      await assert.rejects(changeQr(staffContext, customerId, customer.qrVersion, "ROTATE"));
      await changeQr(context, customerId, customer.qrVersion, "ROTATE");
      await assert.rejects(registerAccess(staffContext, input()));
      await assert.rejects(changeQr(context, customerId, customer.qrVersion, "REVOKE"));
      const rotated = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
      const newInput = () => ({ ...input(), value: `MG1:${rotated.qrToken}` });
      assert.notEqual(rotated.qrToken, customer.qrToken);
      const tomorrow = new Date(today.getTime() + 86400000);
      await db.membership.update({ where: { id: membership.id }, data: { startDate: tomorrow, endDate: tomorrow } });
      assert.equal((await registerAccess(staffContext, newInput())).allowed, false);
      const yesterday = new Date(today.getTime() - 86400000);
      await db.membership.update({ where: { id: membership.id }, data: { startDate: yesterday, endDate: yesterday } });
      const expired = await registerAccess(staffContext, newInput());
      assert.equal(expired.allowed, false);
      assert.equal(expired.membership?.status, "EXPIRED");
      await assert.rejects(
        registerAccess(staffContext, { ...newInput(), override: true, reason: "Exception fixture" }),
      );
      await db.attendance.updateMany({ where: { customerId }, data: { createdAt: new Date(Date.now() - 61000) } });
      const exception = await registerAccess(context, { ...newInput(), override: true, reason: "Exception fixture" });
      assert.equal(exception.allowed, true);
      const visit = await db.attendance.findUniqueOrThrow({ where: { id: exception.attendanceId! } });
      assert.equal(visit.isException, true);
      assert.equal(visit.actorId, admin.id);
      assert.equal(visit.reason, "Exception fixture");
      await db.membership.update({
        where: { id: membership.id },
        data: { status: "FROZEN", startDate: today, endDate: today },
      });
      assert.equal((await registerAccess(staffContext, newInput())).allowed, false);
      await changeQr(context, customerId, rotated.qrVersion, "REVOKE");
      await assert.rejects(registerAccess(context, { ...newInput(), override: true, reason: "Exception fixture" }));
      await assert.rejects(changeQr(staffContext, customerId, rotated.qrVersion + 1, "ISSUE"));
      await changeQr(context, customerId, rotated.qrVersion + 1, "ISSUE");
      const issuedCard = await changeCardCredential(staffContext, { customerId, version: 0, operation: "ISSUE" });
      assert.match(issuedCard.credential ?? "", /^MGC1:[A-Za-z0-9_-]{43}$/);
      const cardCustomer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
      assert.equal(cardCustomer.cardVersion, 1);
      assert.notEqual(cardCustomer.cardTokenHash, issuedCard.credential);
      await assert.rejects(changeCardCredential(staffContext, { customerId, version: 1, operation: "ROTATE" }));
      const cardInput = () => ({ source: "CARD", value: issuedCard.credential, requestKey: randomUUID() });
      await assert.rejects(registerAccess(foreign, cardInput()));
      await db.membership.update({
        where: { id: membership.id },
        data: { status: "ACTIVE", startDate: today, endDate: today },
      });
      await db.attendance.updateMany({ where: { customerId }, data: { createdAt: new Date(Date.now() - 61000) } });
      const cardVisit = await registerAccess(staffContext, cardInput());
      assert.equal(cardVisit.allowed, true);
      assert.equal((await db.attendance.findUniqueOrThrow({ where: { id: cardVisit.attendanceId! } })).source, "CARD");
      const rotatedCard = await changeCardCredential(context, { customerId, version: 1, operation: "ROTATE" });
      await assert.rejects(registerAccess(staffContext, cardInput()));
      assert.match(rotatedCard.credential ?? "", /^MGC1:[A-Za-z0-9_-]{43}$/);
      await db.attendance.updateMany({ where: { customerId }, data: { createdAt: new Date(Date.now() - 61000) } });
      assert.equal(
        (
          await registerAccess(staffContext, {
            source: "CARD",
            value: rotatedCard.credential,
            requestKey: randomUUID(),
          })
        ).allowed,
        true,
      );
      await changeCardCredential(context, { customerId, version: 2, operation: "REVOKE" });
      await assert.rejects(
        registerAccess(staffContext, { source: "CARD", value: rotatedCard.credential, requestKey: randomUUID() }),
      );
      const cardLogs = await db.auditLog.findMany({ where: { gymId: gymA.id, action: { startsWith: "CARD_" } } });
      assert.ok(cardLogs.length >= 3);
      assert.equal(JSON.stringify(cardLogs).includes(issuedCard.credential!), false);
      assert.equal(JSON.stringify(cardLogs).includes(rotatedCard.credential!), false);
      await db.customer.update({ where: { id: customerId }, data: { isActive: false } });
      await assert.rejects(
        registerAccess(context, {
          source: "MANUAL",
          value: customer.code,
          requestKey: randomUUID(),
          override: true,
          reason: "Exception fixture",
        }),
      );
      const logs = await db.auditLog.findMany({ where: { gymId: gymA.id, action: { startsWith: "QR_" } } });
      assert.ok(logs.length >= 3);
      assert.equal(JSON.stringify(logs).includes(payload), false);
      await db.auditLog.deleteMany({ where: { gymId: gymA.id } });
    });
    await t.test(
      "payments atomically activate memberships; pending transfers and duplicate approvals are safe",
      async () => {
        const { randomUUID } = await import("node:crypto");
        const { recordPayment, decidePayment, validateEvidence } = await import("../src/services/payments");
        const { cancelMembership } = await import("../src/services/customers");
        const { todayGuatemala } = await import("../src/lib/membership-rules");
        const ctx = {
          sessionId: "test",
          gym: { id: gymA.id, name: gymA.name, slug: gymA.slug },
          user: { id: admin.id, name: admin.name, email: admin.email, role: "ADMIN" as const },
        };
        const reception = {
          ...ctx,
          user: { id: localStaff.id, name: localStaff.name, email: localStaff.email, role: "STAFF" as const },
        };
        const foreign = { ...ctx, gym: { id: gymB.id, name: gymB.name, slug: gymB.slug } };
        const customer = await db.customer.create({
          data: { gymId: gymA.id, code: "PAY-FIXTURE", firstName: "Pay", lastName: "Test", phone: "55551100" },
        });
        const plan = await db.membershipPlan.findFirstOrThrow({ where: { gymId: gymA.id } });
        const date = new Date(`${todayGuatemala()}T00:00:00Z`);
        const create = async (offset: number) => {
          const day = new Date(date.getTime() + offset * 86400000);
          return db.membership.create({
            data: {
              gymId: gymA.id,
              customerId: customer.id,
              planId: plan.id,
              planName: plan.name,
              appliedPrice: "123.45",
              startDate: day,
              endDate: day,
              requestKey: randomUUID(),
            },
          });
        };
        const cash = await create(0);
        const cashInput = { membershipId: cash.id, method: "CASH", requestKey: randomUUID() };
        // Sin turno abierto el efectivo se rechaza y la membresía sigue pendiente.
        await assert.rejects(recordPayment(reception, cashInput), { code: "CASH_SHIFT_REQUIRED" });
        assert.equal((await db.membership.findUniqueOrThrow({ where: { id: cash.id } })).status, "PENDING");
        const { openCash } = await import("../src/services/cash");
        await openCash(reception, { opening: "0.00", requestKey: randomUUID() });
        await assert.rejects(recordPayment(foreign, cashInput));
        const paid = await Promise.all([recordPayment(reception, cashInput), recordPayment(reception, cashInput)]);
        assert.equal(paid[0], paid[1]);
        assert.equal((await db.membership.findUniqueOrThrow({ where: { id: cash.id } })).status, "ACTIVE");
        await assert.rejects(recordPayment(reception, { ...cashInput, requestKey: randomUUID() }));
        const transfer = await create(1);
        const transferInput = {
          membershipId: transfer.id,
          method: "TRANSFER",
          reference: "BANK-1",
          requestKey: randomUUID(),
        };
        await assert.rejects(recordPayment(reception, transferInput));
        assert.throws(() => validateEvidence(new Uint8Array([1, 2, 3]), "image/png"));
        assert.throws(() => validateEvidence(new Uint8Array(2 * 1024 * 1024 + 1), "image/png"));
        const evidence = {
          bytes: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=",
            "base64",
          ),
          mimeType: "image/png",
        };
        const id = await recordPayment(reception, transferInput, evidence);
        assert.equal((await db.membership.findUniqueOrThrow({ where: { id: transfer.id } })).status, "PENDING");
        assert.equal(
          (
            await db.payment.aggregate({ where: { gymId: gymA.id, status: "CONFIRMED" }, _sum: { amount: true } })
          )._sum.amount?.toFixed(2),
          "123.45",
        );
        await assert.rejects(cancelMembership(ctx, transfer.id));
        await assert.rejects(decidePayment(reception, { id, decision: "CONFIRMED" }));
        await assert.rejects(decidePayment(foreign, { id, decision: "CONFIRMED" }));
        await Promise.all([
          decidePayment(ctx, { id, decision: "CONFIRMED" }),
          decidePayment(ctx, { id, decision: "CONFIRMED" }),
        ]);
        assert.equal(
          (
            await db.payment.aggregate({ where: { gymId: gymA.id, status: "CONFIRMED" }, _sum: { amount: true } })
          )._sum.amount?.toFixed(2),
          "246.90",
        );
        assert.equal(await db.auditLog.count({ where: { entityId: id, action: "PAYMENT_CONFIRMED" } }), 1);
        const rejected = await create(2);
        const rejectedId = await recordPayment(
          reception,
          { ...transferInput, membershipId: rejected.id, requestKey: randomUUID() },
          evidence,
        );
        await assert.rejects(decidePayment(ctx, { id: rejectedId, decision: "REJECTED", reason: "no" }));
        await decidePayment(ctx, { id: rejectedId, decision: "REJECTED", reason: "No se recibió en el banco" });
        assert.equal((await db.membership.findUniqueOrThrow({ where: { id: rejected.id } })).status, "PENDING");
        await assert.rejects(decidePayment(ctx, { id: rejectedId, decision: "CONFIRMED" }));
        await recordPayment(reception, { membershipId: rejected.id, method: "CASH", requestKey: randomUUID() });
        const expired = await create(-1);
        await assert.rejects(
          recordPayment(reception, { membershipId: expired.id, method: "CASH", requestKey: randomUUID() }),
        );
        await db.auditLog.deleteMany({ where: { gymId: gymA.id } });
      },
    );
    await t.test("same email belongs to separate gyms; sessions resolve the correct tenant and role", async () => {
      const first = await authenticate({ gymSlug: gymA.slug, email, password });
      const second = await authenticate({ gymSlug: gymB.slug, email, password });
      // La misma clave en dos gimnasios es ambigua: sin identificador no se elige ninguno.
      await assert.rejects(authenticate({ email, password }), { code: "INVALID_CREDENTIALS" });
      const contextA = await resolveSessionToken(first.token);
      const contextB = await resolveSessionToken(second.token);
      assert.equal(contextA?.gym.id, gymA.id);
      assert.equal(contextA?.user.role, "ADMIN");
      assert.equal(contextB?.gym.id, gymB.id);
      assert.equal(contextB?.user.role, "STAFF");
      const saved = await db.session.findUniqueOrThrow({ where: { tokenHash: hashSessionToken(first.token) } });
      assert.notEqual(saved.tokenHash, first.token);
      assert.ok(saved.expiresAt > new Date());
      const audit = await db.auditLog.count({ where: { gymId: gymA.id, actorId: admin.id, action: "AUTH_LOGIN" } });
      assert.equal(audit, 1);
    });

    await t.test("dashboard ADMIN sees only its gym; STAFF sees only its own users, sessions and audit", async () => {
      const adminLogin = await authenticate({ gymSlug: gymA.slug, email, password });
      const staffLogin = await authenticate({ gymSlug: gymA.slug, email: localStaffEmail, password });
      const adminContext = await resolveSessionToken(adminLogin.token);
      const staffContext = await resolveSessionToken(staffLogin.token);
      assert.ok(adminContext);
      assert.ok(staffContext);
      const { todayGuatemala } = await import("../src/lib/membership-rules");
      const { randomUUID } = await import("node:crypto");
      const today = new Date(`${todayGuatemala()}T00:00:00Z`);
      const createAttendanceFixture = async (
        gymId: string,
        actorId: string,
        code: string,
        visitAgeDays: number | null,
        membershipStatus: "ACTIVE" | "PENDING" = "ACTIVE",
        isActive = true,
        consent = false,
      ) => {
        const customer = await db.customer.create({
          data: {
            gymId,
            code,
            firstName: "Seguimiento",
            lastName: code,
            phone: "55550001",
            whatsapp: consent ? "55550001" : "",
            communicationConsent: consent,
            isActive,
          },
        });
        const plan = await db.membershipPlan.create({
          data: { gymId, name: `Plan ${code}`, price: "10.00", durationDays: 30 },
        });
        const membership = await db.membership.create({
          data: {
            gymId,
            customerId: customer.id,
            planId: plan.id,
            planName: plan.name,
            appliedPrice: "10.00",
            startDate: new Date(today.getTime() - 30 * 86_400_000),
            endDate: new Date(today.getTime() + 30 * 86_400_000),
            status: membershipStatus,
            requestKey: randomUUID(),
          },
        });
        if (visitAgeDays !== null) {
          await db.attendance.create({
            data: {
              gymId,
              customerId: customer.id,
              membershipId: membership.id,
              actorId,
              requestKey: randomUUID(),
              source: "MANUAL",
              createdAt: new Date(Date.now() - visitAgeDays * 86_400_000),
            },
          });
        }
        return customer.id;
      };
      const atRiskId = await createAttendanceFixture(
        gymA.id,
        localStaff.id,
        `RISK-${suffix}`,
        14.01,
        "ACTIVE",
        true,
        true,
      );
      const recentVisitId = await createAttendanceFixture(gymA.id, localStaff.id, `RECENT-${suffix}`, 2);
      const boundaryId = await createAttendanceFixture(gymA.id, localStaff.id, `BOUNDARY-${suffix}`, 13.99);
      const pendingMemberId = await createAttendanceFixture(gymA.id, localStaff.id, `PENDING-${suffix}`, 20, "PENDING");
      const neverVisitedId = await createAttendanceFixture(gymA.id, localStaff.id, `NEVER-${suffix}`, null);
      const foreignRiskId = await createAttendanceFixture(gymB.id, staff.id, `FOREIGN-${suffix}`, 20);
      await db.auditLog.createMany({
        data: [
          { gymId: gymA.id, actorId: admin.id, action: "TEST_ADMIN_ONLY", entity: "User" },
          { gymId: gymA.id, actorId: localStaff.id, action: "TEST_STAFF_ONLY", entity: "User" },
          { gymId: gymB.id, actorId: staff.id, action: "TEST_OTHER_GYM", entity: "User" },
        ],
      });
      const adminDashboard = await getDashboardData(adminContext);
      assert.deepEqual(
        adminDashboard.attendanceRisk.map((customer) => customer.id),
        [atRiskId],
      );
      assert.equal(adminDashboard.attendanceRisk[0]?.communicationConsent, true);
      assert.equal(adminDashboard.attendanceRiskDays, 14);
      assert.equal(adminDashboard.usersCount, 2);
      assert.deepEqual(new Set(adminDashboard.users.map((user) => user.id)), new Set([admin.id, localStaff.id]));
      assert.equal(
        adminDashboard.recentActivity.some((event) => event.action === "TEST_OTHER_GYM"),
        false,
      );
      assert.equal(
        adminDashboard.recentActivity.some((event) => event.action === "TEST_STAFF_ONLY"),
        true,
      );
      assert.equal(
        adminDashboard.recentActivity.some((event) => event.action === "TEST_ADMIN_ONLY"),
        true,
      );
      const staffDashboard = await getDashboardData(staffContext);
      assert.deepEqual(
        staffDashboard.attendanceRisk.map((customer) => customer.id),
        [atRiskId],
      );
      assert.equal(staffDashboard.usersCount, 1);
      assert.equal(staffDashboard.activeSessionsCount, 1);
      assert.deepEqual(
        staffDashboard.users.map((user) => user.id),
        [localStaff.id],
      );
      assert.ok(staffDashboard.recentActivity.length > 0);
      assert.ok(staffDashboard.recentActivity.every((event) => event.actorName === localStaff.name));
      assert.equal(
        staffDashboard.weeklyActivity.reduce((total, day) => total + day.count, 0),
        2,
      );
      await db.user.update({ where: { id: localStaff.id }, data: { isActive: false } });
      const afterDeactivation = await getDashboardData(adminContext);
      assert.equal(afterDeactivation.activeUsersCount, adminDashboard.activeUsersCount - 1);
      assert.equal(afterDeactivation.activeSessionsCount, adminDashboard.activeSessionsCount - 1);
      await db.user.update({ where: { id: localStaff.id }, data: { isActive: true } });
      await db.attendance.deleteMany({
        where: { customerId: { in: [atRiskId, recentVisitId, boundaryId, pendingMemberId, foreignRiskId] } },
      });
      await db.membership.deleteMany({
        where: {
          customerId: { in: [atRiskId, recentVisitId, boundaryId, pendingMemberId, neverVisitedId, foreignRiskId] },
        },
      });
      await db.membershipPlan.deleteMany({
        where: {
          name: {
            in: [
              `Plan RISK-${suffix}`,
              `Plan RECENT-${suffix}`,
              `Plan BOUNDARY-${suffix}`,
              `Plan PENDING-${suffix}`,
              `Plan NEVER-${suffix}`,
              `Plan FOREIGN-${suffix}`,
            ],
          },
        },
      });
      await db.customer.deleteMany({
        where: { id: { in: [atRiskId, recentVisitId, boundaryId, pendingMemberId, neverVisitedId, foreignRiskId] } },
      });
    });

    await t.test("composite foreign keys reject cross-gym session and audit actors", async () => {
      const token = createSessionToken();
      await assert.rejects(
        db.session.create({
          data: {
            gymId: gymA.id,
            userId: staff.id,
            tokenHash: token.tokenHash,
            expiresAt: new Date(Date.now() + 60_000),
          },
        }),
      );
      await assert.rejects(
        db.auditLog.create({ data: { gymId: gymA.id, actorId: staff.id, action: "INVALID", entity: "User" } }),
      );
    });

    await t.test("revocation is persistent and idempotent; expired sessions cannot authenticate", async () => {
      const login = await authenticate({ gymSlug: gymA.slug, email, password });
      await revokeSession(login.token);
      await revokeSession(login.token);
      assert.equal(await resolveSessionToken(login.token), null);
      assert.equal(await db.auditLog.count({ where: { gymId: gymA.id, action: "AUTH_LOGOUT" } }), 1);
      const expired = createSessionToken();
      await db.session.create({
        data: {
          gymId: gymA.id,
          userId: admin.id,
          tokenHash: expired.tokenHash,
          expiresAt: new Date(Date.now() - 1000),
        },
      });
      assert.equal(await resolveSessionToken(expired.token), null);
      assert.equal(await resolveSessionToken("tampered"), null);
    });

    await t.test("deactivated users and gyms immediately lose session access", async () => {
      const login = await authenticate({ gymSlug: gymA.slug, email, password });
      await db.user.update({ where: { id: admin.id }, data: { isActive: false } });
      assert.equal(await resolveSessionToken(login.token), null);
      await db.user.update({ where: { id: admin.id }, data: { isActive: true } });
      await db.gym.update({ where: { id: gymA.id }, data: { isActive: false } });
      assert.equal(await resolveSessionToken(login.token), null);
      await db.gym.update({ where: { id: gymA.id }, data: { isActive: true } });
      assert.ok(await resolveSessionToken(login.token));
    });

    await t.test("concurrent failures cannot bypass the database rate limiter", async () => {
      const results = await Promise.allSettled(
        Array.from({ length: 6 }, () => authenticate({ gymSlug: gymB.slug, email, password: "wrong password" })),
      );
      const failures = results.map((result) => (result.status === "rejected" ? (result.reason as unknown) : null));
      assert.equal(
        failures.filter((error) => error instanceof AppError && error.code === "INVALID_CREDENTIALS").length,
        5,
      );
      assert.equal(
        failures.filter((error) => error instanceof AppError && error.code === "TOO_MANY_ATTEMPTS").length,
        1,
      );
      await assert.rejects(
        authenticate({ gymSlug: gymB.slug, email, password }),
        (error: unknown) => error instanceof AppError && error.code === "TOO_MANY_ATTEMPTS",
      );
      // Another tenant's account with the same email stays usable.
      assert.ok((await authenticate({ gymSlug: gymA.slug, email, password })).token);
    });

    await t.test(
      "with a trusted client IP, another origin cannot lock the owner out and one IP is capped",
      async () => {
        const { attemptKeys: keysFor, IP_MAX_ATTEMPTS } = await import("../src/lib/auth/service");
        const octet = () => 1 + (randomBytes(1)[0]! % 250);
        const attacker = `198.18.${octet()}.${octet()}`,
          owner = `198.19.${octet()}.${octet()}`;
        const account = `${gymA.slug}\0${localStaffEmail}`;
        const created = [attacker, owner].flatMap((ip) =>
          Object.values(keysFor("login", account, ip, "")).filter((key): key is string => !!key),
        );
        try {
          for (let i = 0; i < 5; i++)
            await assert.rejects(
              authenticate({ gymSlug: gymA.slug, email: localStaffEmail, password: "wrong password" }, attacker),
              (error: unknown) => error instanceof AppError && error.code === "INVALID_CREDENTIALS",
            );
          await assert.rejects(
            authenticate({ gymSlug: gymA.slug, email: localStaffEmail, password }, attacker),
            (error: unknown) => error instanceof AppError && error.code === "TOO_MANY_ATTEMPTS",
          );
          assert.ok(
            (await authenticate({ gymSlug: gymA.slug, email: localStaffEmail, password }, owner)).token,
            "el dueño entra desde su propia red",
          );
          // Una sola IP no puede probar cuentas sin límite (rociado de contraseñas / consumo de scrypt).
          const ipKey = keysFor("login", account, attacker, "").ip!;
          await db.loginAttempt.update({ where: { key: ipKey }, data: { attempts: IP_MAX_ATTEMPTS } });
          const other = `spray-${suffix}@example.test`;
          created.push(
            ...Object.values(keysFor("login", `${gymA.slug}\0${other}`, attacker, "")).filter(
              (key): key is string => !!key,
            ),
          );
          await assert.rejects(
            authenticate({ gymSlug: gymA.slug, email: other, password: "wrong password" }, attacker),
            (error: unknown) => error instanceof AppError && error.code === "TOO_MANY_ATTEMPTS",
          );
        } finally {
          await db.loginAttempt.deleteMany({ where: { key: { in: created } } });
        }
      },
    );
  } finally {
    const gymIds = gyms.map((gym) => gym.id);
    await db.inventoryMovement.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.salePayment.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.saleItem.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.sale.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.product.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.paymentEvidence.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.payment.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.cashShift.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.attendance.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.membership.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.assistedMessage.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.customer.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.membershipPlan.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.session.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.auditLog.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.user.deleteMany({ where: { gymId: { in: gymIds } } });
    await db.gym.deleteMany({ where: { id: { in: gymIds } } });
    await db.loginAttempt.deleteMany({ where: { key: { in: attemptKeys } } });
    await db.$disconnect();
  }
});
