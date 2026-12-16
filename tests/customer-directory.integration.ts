import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
test("customer directory: server search, real counts per filter and stable pages", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { searchWhere, filterWhere, parseDirectoryParams, DIRECTORY_FILTERS } =
    await import("../src/services/customer-directory");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const today = todayGuatemala(),
    date = (days: number) => new Date(new Date(`${today}T00:00:00.000Z`).getTime() + days * 86400000);
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Directory test" } }),
    other = await db.gym.create({ data: { slug: randomUUID(), name: "Other gym" } });
  const actor = await db.user.create({
    data: { gymId: gym.id, name: "Test", email: "test@example.test", role: "ADMIN", passwordHash: "disabled" },
  });
  const plan = await db.membershipPlan.create({
    data: { gymId: gym.id, name: "Monthly", price: "100.00", durationDays: 30 },
  });
  t.after(async () => {
    for (const g of [gym.id, other.id]) {
      await db.attendance.deleteMany({ where: { gymId: g } });
      await db.membership.deleteMany({ where: { gymId: g } });
      await db.customer.deleteMany({ where: { gymId: g } });
    }
    await db.membershipPlan.deleteMany({ where: { gymId: gym.id } });
    await db.user.deleteMany({ where: { gymId: gym.id } });
    await db.gym.deleteMany({ where: { id: { in: [gym.id, other.id] } } });
  });
  const customer = async (
    code: string,
    firstName: string,
    lastName: string,
    phone: string,
    data: { createdAt?: Date; gymId?: string } = {},
  ) =>
    db.customer.create({
      data: {
        gymId: data.gymId ?? gym.id,
        code,
        firstName,
        lastName,
        phone,
        ...(data.createdAt ? { createdAt: data.createdAt } : {}),
      },
    });
  const membership = (customerId: string, status: "ACTIVE" | "PENDING" | "EXPIRED", start: number, end: number) =>
    db.membership.create({
      data: {
        gymId: gym.id,
        customerId,
        planId: plan.id,
        planName: "Monthly",
        startDate: date(start),
        endDate: date(end),
        appliedPrice: "100.00",
        status,
        requestKey: randomUUID(),
      },
    });
  const old = new Date(Date.now() - 40 * 86400000);
  const juan = await customer("D-1", "Juan", "Pérez López", "55123456", { createdAt: old });
  await membership(juan.id, "ACTIVE", -5, 25);
  const soon = await customer("D-2", "Ana", "Soto", "55559999", { createdAt: old });
  const soonMembership = await membership(soon.id, "ACTIVE", -25, 3);
  // Vigente por vencer, pero renovada con otra vigente más larga: cuenta como Vigente, no Por vencer.
  const renewed = await customer("D-3", "Luis", "Mora", "55558888", { createdAt: old });
  await membership(renewed.id, "ACTIVE", -25, 3);
  await membership(renewed.id, "ACTIVE", -1, 40);
  const pending = await customer("D-4", "Eva", "Ruiz", "55557777", { createdAt: old });
  await membership(pending.id, "PENDING", 0, 30);
  const expired = await customer("D-5", "Leo", "Paz", "55556666", { createdAt: old });
  await membership(expired.id, "EXPIRED", -60, -30);
  const fresh = await customer("D-6", "Juana", "Nueva", "55554444");
  await db.attendance.create({
    data: {
      gymId: gym.id,
      customerId: soon.id,
      membershipId: soonMembership.id,
      actorId: actor.id,
      requestKey: randomUUID(),
      source: "QR",
    },
  });
  await customer("D-1", "Juan", "Pérez", "55123456", { gymId: other.id });
  const ids = async (where: object) =>
    (
      await db.customer.findMany({
        where: { AND: [{ gymId: gym.id, isActive: true }, where] },
        select: { code: true },
        orderBy: { code: "asc" },
      })
    ).map((c) => c.code);
  const count = async (q: string, filter: (typeof DIRECTORY_FILTERS)[number]) =>
    db.customer.count({
      where: { AND: [{ gymId: gym.id, isActive: true, ...searchWhere(q) }, filterWhere(filter, today)] },
    });

  await t.test("search matches full names across fields and phones typed with spaces or dashes", async () => {
    assert.deepEqual(await ids(searchWhere("juan pérez")!), ["D-1"]);
    assert.deepEqual(await ids(searchWhere("Pérez López")!), ["D-1"]);
    assert.deepEqual(await ids(searchWhere("5512 3456")!), ["D-1"]);
    assert.deepEqual(await ids(searchWhere("55123456")!), ["D-1"]);
    assert.deepEqual(await ids(searchWhere("d-4")!), ["D-4"]);
    assert.deepEqual(await ids(searchWhere("juan")!), ["D-1", "D-6"]);
    assert.equal(searchWhere("   "), undefined);
  });
  await t.test("each filter counts the whole directory with the same rules as the row status", async () => {
    const counts = Object.fromEntries(
      await Promise.all(DIRECTORY_FILTERS.map(async (key) => [key, await count("", key)])),
    );
    assert.deepEqual(counts, { all: 6, today: 1, novisit: 2, active: 3, expiring: 1, pending: 1, inactive: 2 });
    assert.deepEqual(await ids(filterWhere("expiring", today)), ["D-2"]);
    assert.deepEqual(await ids(filterWhere("novisit", today)), ["D-1", "D-3"]);
    assert.deepEqual(await ids(filterWhere("inactive", today)), ["D-5", "D-6"]);
    assert.equal(await count("juan", "active"), 1);
  });
  await t.test("pages are disjoint and ordered; URL params are bounded", async () => {
    const page = (n: number) =>
      db.customer.findMany({
        where: { gymId: gym.id, isActive: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (n - 1) * 4,
        take: 4,
        select: { id: true },
      });
    const [a, b] = [await page(1), await page(2)];
    assert.equal(a.length, 4);
    assert.equal(b.length, 2);
    assert.equal(new Set([...a, ...b].map((r) => r.id)).size, 6);
    assert.deepEqual(parseDirectoryParams({ filter: "bogus", view: "x", page: "-3" }), {
      q: "",
      archived: false,
      filter: "all",
      view: "table",
      page: 1,
    });
    assert.deepEqual(
      parseDirectoryParams({ q: "  ana ", status: "archived", filter: "expiring", view: "board", page: "2.7" }),
      { q: "ana", archived: true, filter: "expiring", view: "board", page: 2 },
    );
    assert.equal(parseDirectoryParams({ page: "999999999" }).page, 10000);
  });
  void fresh;
  void renewed;
  void pending;
  void expired;
});
test("collections: latest membership per customer chosen in SQL, no silent truncation", async (t) => {
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { getCollections } = await import("../src/services/collections");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const today = todayGuatemala(),
    date = (days: number) => new Date(new Date(`${today}T00:00:00.000Z`).getTime() + days * 86400000);
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Collections test" } });
  const user = await db.user.create({
    data: { gymId: gym.id, name: "Test", email: "test@example.test", role: "ADMIN", passwordHash: "disabled" },
  });
  const plan = await db.membershipPlan.create({
    data: { gymId: gym.id, name: "Monthly", price: "100.00", durationDays: 30 },
  });
  t.after(async () => {
    await db.membership.deleteMany({ where: { gymId: gym.id } });
    await db.customer.deleteMany({ where: { gymId: gym.id } });
    await db.membershipPlan.deleteMany({ where: { gymId: gym.id } });
    await db.user.deleteMany({ where: { gymId: gym.id } });
    await db.gym.delete({ where: { id: gym.id } });
  });
  // 2 100 socios vigentes lejos del vencimiento (antes llenaban el tope de 2 000) y, debajo, los que sí requieren cobro.
  const filler = Array.from({ length: 2100 }, (_, i) => ({
    id: `f${i}-${gym.id}`.slice(0, 30),
    gymId: gym.id,
    code: `F${i}`,
    firstName: "F",
    lastName: String(i),
    phone: "55550000",
  }));
  await db.customer.createMany({ data: filler });
  await db.membership.createMany({
    data: filler.map((c) => ({
      gymId: gym.id,
      customerId: c.id,
      planId: plan.id,
      planName: "Monthly",
      startDate: date(-1),
      endDate: date(60),
      appliedPrice: "100.00",
      status: "ACTIVE" as const,
      requestKey: randomUUID(),
    })),
  });
  const person = async (code: string, memberships: { status: "ACTIVE" | "PENDING"; end: number }[]) => {
    const c = await db.customer.create({
      data: { gymId: gym.id, code, firstName: code, lastName: "X", phone: "55551111" },
    });
    for (const m of memberships)
      await db.membership.create({
        data: {
          gymId: gym.id,
          customerId: c.id,
          planId: plan.id,
          planName: "Monthly",
          startDate: date(m.end - 30),
          endDate: date(m.end),
          appliedPrice: "100.00",
          status: m.status,
          requestKey: randomUUID(),
        },
      });
    return c;
  };
  await person("OVERDUE", [{ status: "ACTIVE", end: -10 }]);
  await person("SOON", [{ status: "ACTIVE", end: 3 }]);
  await person("PENDING", [{ status: "PENDING", end: 30 }]);
  await person("RENEWED", [
    { status: "ACTIVE", end: -5 },
    { status: "ACTIVE", end: 25 },
  ]);
  const rows = await getCollections({ gym, user, sessionId: "test" }, randomUUID);
  assert.deepEqual(
    rows.map((r) => [r.code, r.kind]),
    [
      ["OVERDUE", "overdue"],
      ["PENDING", "pending"],
      ["SOON", "soon"],
    ],
  );
});
