import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("home overview: ADMIN only, tenant isolation, Guatemala days and unique members", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  const { getDb } = await import("../src/lib/db");
  const { getHomeOverview } = await import("../src/services/home-overview");
  const { createExpense } = await import("../src/services/expenses");
  const db = getDb();
  t.after(() => db.$disconnect());
  const make = async () => {
    const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated home tests" } });
    const user = await db.user.create({
      data: { gymId: gym.id, email: "admin@example.test", name: "Admin", role: "ADMIN", passwordHash: "disabled" },
    });
    return { gym, user, sessionId: "test" };
  };
  const ctx = await make(),
    other = await make();
  const gymId = ctx.gym.id;
  const today = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
  const date = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86400000);
  const plan = await db.membershipPlan.create({ data: { gymId, name: "Mensual", price: "100.00", durationDays: 30 } });
  const customer = (code: string) =>
    db.customer.create({ data: { gymId, code, firstName: code, lastName: "Prueba", phone: "55550000" } });
  const membership = (customerId: string, start: number, end: number) =>
    db.membership.create({
      data: {
        gymId,
        customerId,
        planId: plan.id,
        planName: "Mensual",
        startDate: date(start),
        endDate: date(end),
        appliedPrice: "100.00",
        status: "ACTIVE",
        requestKey: randomUUID(),
      },
    });
  const expiring = await customer("A"),
    renewed = await customer("B");
  await membership(expiring.id, -20, 3);
  await membership(renewed.id, -20, 3);
  await membership(renewed.id, 4, 33);
  await createExpense(ctx, {
    category: "Servicios",
    description: "Gasto de prueba",
    amount: "0.30",
    method: "CASH",
    paidAt: today,
    requestKey: randomUUID(),
  });

  // Periodo anterior: primer día del mes pasado; otro gimnasio no debe sumar.
  const lastMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1))
    .toISOString()
    .slice(0, 10);
  await createExpense(ctx, {
    category: "Servicios",
    description: "Gasto del mes pasado",
    amount: "0.20",
    method: "CASH",
    paidAt: lastMonth,
    requestKey: randomUUID(),
  });
  await createExpense(other, {
    category: "Servicios",
    description: "Ajeno",
    amount: "9.00",
    method: "CASH",
    paidAt: lastMonth,
    requestKey: randomUUID(),
  });

  const data = await getHomeOverview(ctx);
  assert.equal(data.previous.from, lastMonth);
  assert.equal(data.previous.expenses, "0.20");
  assert.equal(data.previous.profit, "-0.20");
  assert.equal(data.previous.income, "0.00");
  // Conteo en SQL: un socio cuenta una vez y la renovación ya pagada lo saca de «por vencer».
  assert.equal(data.active.total, 2);
  assert.deepEqual(data.active.people.map((p) => p.id).sort(), [expiring.id, renewed.id].sort());
  assert.equal(data.expiring.total, 1);
  assert.deepEqual(
    data.expiring.people.map((p) => p.id),
    [expiring.id],
  );
  assert.equal(data.newCustomers.total, 2);
  assert.equal(data.expenses, "0.30");
  assert.equal(data.profit, "-0.30");
  assert.equal(data.days.find((d) => d.date === today)?.expenses, "0.30");
  const foreign = await getHomeOverview(other);
  assert.equal(foreign.active.total + foreign.newCustomers.total, 0);
  assert.equal(foreign.active.people.length + foreign.expiring.people.length, 0);
  assert.equal(foreign.expenses, "0.00");
  assert.equal(foreign.previous.expenses, "9.00");
  await assert.rejects(getHomeOverview({ ...ctx, user: { ...ctx.user, role: "STAFF" } }), { code: "FORBIDDEN" });
});
