import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("reportes: filtros, atención, paginación y CSV por lotes", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { getCommercialReport } = await import("../src/services/reports");
  const { commercialCsv } = await import("../src/services/report-export");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated reports" } });
  const user = await db.user.create({
    data: {
      gymId: gym.id,
      name: "=Admin",
      email: "admin@example.test",
      role: "ADMIN",
      passwordHash: "disabled-test-account",
    },
  });
  const employee = await db.user.create({
    data: {
      gymId: gym.id,
      name: "Reception",
      email: "staff@example.test",
      role: "STAFF",
      passwordHash: "disabled-test-account",
    },
  });
  const ctx = { gym, user, sessionId: "test" },
    staff = { gym, user: employee, sessionId: "test" };
  const otherGym = await db.gym.create({ data: { slug: randomUUID(), name: "Foreign reports" } });
  const other = { ...ctx, gym: otherGym };
  const customer = await db.customer.create({
    data: { gymId: gym.id, code: "ATTEND", firstName: "Test", lastName: "Visits", phone: "55555555" },
  });
  for (const [index, date] of [
    "2020-01-01T05:59:59Z",
    "2020-01-01T06:00:00Z",
    "2020-01-02T05:59:59Z",
    "2020-01-02T06:00:00Z",
  ].entries()) {
    await db.attendance.create({
      data: {
        gymId: gym.id,
        customerId: customer.id,
        actorId: index === 2 ? employee.id : user.id,
        source: "MANUAL",
        isException: true,
        reason: "Isolated report fixture",
        requestKey: randomUUID(),
        createdAt: new Date(date),
      },
    });
  }
  const date = new Date("2020-01-01T12:00:00Z");
  const sales = Array.from({ length: 503 }, (_, i) => ({
    id: randomUUID(),
    gymId: gym.id,
    actorId: i === 502 ? employee.id : user.id,
    requestKey: randomUUID(),
    total: "0.10",
    createdAt: date,
  }));
  await db.sale.createMany({ data: sales });
  await db.salePayment.createMany({
    data: sales.map((s) => ({ id: randomUUID(), saleId: s.id, gymId: gym.id, amount: "0.10", createdAt: date })),
  });
  const report = (filters = {}) => getCommercialReport(ctx, "2020-01-01", "2020-01-01", filters);
  await t.test("unique attended customers and daily visits respect civil boundaries and employee", async () => {
    const [stored] = await db.$queryRaw<
      { instant: string }[]
    >`SELECT to_char(min("createdAt") AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS instant FROM "Attendance" WHERE "gymId"=${gym.id}`;
    assert.equal(stored.instant, "2020-01-01T05:59:59Z");
    const data = await report();
    assert.equal(data.attended, 1);
    assert.equal(data.visits, 2);
    assert.deepEqual(data.attendance, [{ day: "2020-01-01", visits: 2, customers: 1 }]);
    assert.equal((await report({ employee: employee.id })).visits, 1);
    assert.equal((await report({ method: "TRANSFER", q: "no-match" })).visits, 2);
  });
  await t.test("exact totals, stable pages, employee/method/search and tenant isolation", async () => {
    const a = await report(),
      b = await report({ page: 2 });
    assert.equal(a.total, "50.30");
    assert.equal(a.rowCount, 503);
    assert.equal(a.rows.length, 25);
    assert.equal(a.shifts[0].amount, "50.30");
    assert.equal(a.employees.length, 2);
    assert.equal(b.total, a.total);
    assert.equal(
      a.rows.some((r) => b.rows.some((s) => s.id === r.id)),
      false,
    );
    assert.equal((await report({ page: 22 })).rows.length, 0);
    assert.equal((await report({ employee: employee.id })).total, "0.10");
    assert.equal((await report({ method: "TRANSFER" })).total, "0.00");
    assert.equal((await report({ q: "Reception" })).total, "0.10");
    assert.equal((await report({ q: a.rows[0].id })).rowCount, 1);
    assert.equal((await report({ employee: "foreign" })).rowCount, 0);
    assert.equal((await getCommercialReport(other, "2020-01-01", "2020-01-01")).rowCount, 0);
    assert.equal((await getCommercialReport(staff, "2020-01-01", "2020-01-01", { employee: user.id })).total, "0.10");
  });
  await t.test("export spans batches exactly once, matches filters and guards formulas/role", async () => {
    const chunks = [];
    for await (const chunk of commercialCsv(ctx, "2020-01-01", "2020-01-01")) chunks.push(chunk);
    assert.equal(chunks.length, 3);
    const lines = chunks.join("").trim().split("\r\n");
    assert.equal(lines.length, 504);
    assert.equal(new Set(lines.slice(1).map((l) => l.split(",")[0])).size, 503);
    assert.ok(chunks.join("").includes('"\'=Admin"'));
    let filtered = "";
    for await (const chunk of commercialCsv(ctx, "2020-01-01", "2020-01-01", { employee: employee.id, page: 22 }))
      filtered += chunk;
    assert.equal(filtered.trim().split("\r\n").length, 2);
    assert.ok(filtered.includes("Reception"));
    await assert.rejects(commercialCsv(staff, "2020-01-01", "2020-01-01").next(), { code: "FORBIDDEN" });
    let empty = "";
    for await (const chunk of commercialCsv(other, "2020-01-01", "2020-01-01")) empty += chunk;
    assert.equal(empty.trim().split("\r\n").length, 1);
  });
  await t.test("refund uses original employee and refund shift; transfer recognized only on approval", async () => {
    const { openCash } = await import("../src/services/cash");
    const { createSale, decideSalePayment } = await import("../src/services/inventory");
    const { compensatePayment } = await import("../src/services/compensations");
    const { todayGuatemala } = await import("../src/lib/membership-rules");
    const staffShift = await openCash(staff, { opening: "0", requestKey: randomUUID() });
    const adminShift = await openCash(ctx, { opening: "10", requestKey: randomUUID() });
    const product = await db.product.create({
      data: {
        gymId: gym.id,
        sku: "REPORT",
        name: "Report product",
        category: "Test",
        cost: "0.10",
        price: "1.25",
        stock: 10,
      },
    });
    const sale = await createSale(staff, {
      method: "CASH",
      received: true,
      requestKey: randomUUID(),
      items: [{ productId: product.id, quantity: 1, version: product.version }],
    });
    const payment = await db.salePayment.findUniqueOrThrow({ where: { saleId: sale } });
    await compensatePayment(ctx, {
      source: "SALE",
      sourceId: payment.id,
      amount: "1.25",
      revision: 0,
      requestKey: randomUUID(),
      kind: "VOID",
      acknowledged: true,
      reason: "Reintegro de prueba aislada",
      restock: true,
    });
    const today = todayGuatemala();
    const data = await getCommercialReport(ctx, today, today, { employee: employee.id, method: "CASH" });
    assert.equal(data.gross, "1.25");
    assert.equal(data.refunds, "1.25");
    assert.equal(data.total, "0.00");
    assert.equal(data.shifts.find((s) => s.id === staffShift)?.amount, "1.25");
    assert.equal(data.shifts.find((s) => s.id === adminShift)?.amount, "-1.25");
    assert.equal(data.employees.length, 1);
    assert.equal(data.employees[0].name, employee.name);
    let csv = "";
    for await (const chunk of commercialCsv(ctx, today, today, { q: payment.id })) csv += chunk;
    assert.equal(csv.trim().split("\r\n").length, 3);
    // El reintegro sale como número (sin apóstrofo) para que la hoja de cálculo lo incluya en las sumas.
    assert.ok(csv.includes('"-1.25"'));
    assert.ok(!csv.includes("'-1.25"));
    const updated = await db.product.findUniqueOrThrow({ where: { id: product.id } });
    const transfer = await createSale(
      staff,
      {
        method: "TRANSFER",
        reference: "test-bank",
        requestKey: randomUUID(),
        items: [{ productId: product.id, quantity: 1, version: updated.version }],
      },
      { bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), mimeType: "image/png" },
    );
    assert.equal((await getCommercialReport(ctx, today, today, { method: "TRANSFER" })).total, "0.00");
    await decideSalePayment(ctx, { id: transfer, decision: "CONFIRMED" });
    assert.equal(
      (await getCommercialReport(ctx, today, today, { method: "TRANSFER", employee: employee.id })).total,
      "1.25",
    );
  });
  await t.test("closing pages and export retain original and latest correction", async () => {
    const { getCashClosingReport, correctCashClosing } = await import("../src/services/cash-corrections");
    const { closingCsv } = await import("../src/services/report-export");
    const shifts = Array.from({ length: 26 }, () => ({
      id: randomUUID(),
      gymId: gym.id,
      actorId: user.id,
      requestKey: randomUUID(),
      opening: "10",
      expected: "10",
      counted: "10",
      difference: "0",
      openedAt: date,
      closedAt: date,
    }));
    await db.cashShift.createMany({ data: shifts });
    await correctCashClosing(ctx, {
      cashShiftId: shifts[0].id,
      counted: "11",
      revision: 0,
      reason: "Reconteo de prueba aislada",
      requestKey: randomUUID(),
    });
    assert.equal((await getCashClosingReport(ctx, "2020-01-01", "2020-01-01", { page: 1 })).length, 25);
    assert.equal((await getCashClosingReport(ctx, "2020-01-01", "2020-01-01", { page: 2 })).length, 1);
    const filtered = await getCashClosingReport(ctx, "2020-01-01", "2020-01-01", { q: shifts[0].id });
    assert.equal(filtered[0].originalCounted, "10.00");
    assert.equal(filtered[0].counted, "11.00");
    let csv = "";
    for await (const chunk of closingCsv(ctx, "2020-01-01", "2020-01-01")) csv += chunk;
    assert.equal(csv.trim().split("\r\n").length, 27);
    assert.ok(csv.includes("Reconteo de prueba aislada"));
    await assert.rejects(closingCsv(staff, "2020-01-01", "2020-01-01").next(), { code: "FORBIDDEN" });
  });
  await t.test("SQL aggregation equals the previous in-memory report for every filter", async () => {
    const { legacyCommercialReport } = await import("./reports-legacy");
    const { openCash } = await import("../src/services/cash");
    const { requestMembership } = await import("../src/services/customers");
    const { recordPayment, decidePayment } = await import("../src/services/payments");
    const { createSale, decideSalePayment } = await import("../src/services/inventory");
    const { compensatePayment } = await import("../src/services/compensations");
    const { todayGuatemala } = await import("../src/lib/membership-rules");
    const today = todayGuatemala();
    const png = { bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), mimeType: "image/png" };
    const gym2 = await db.gym.create({ data: { slug: randomUUID(), name: "Report equivalence" } });
    const person = (name: string, role: "ADMIN" | "STAFF") =>
      db.user.create({
        data: {
          gymId: gym2.id,
          name,
          email: `${randomUUID()}@example.test`,
          role,
          passwordHash: "disabled-test-account",
        },
      });
    const admin = { gym: gym2, user: await person("Ana Admin", "ADMIN"), sessionId: "test" };
    const desk = { gym: gym2, user: await person("Beto Recepción", "STAFF"), sessionId: "test" };
    const adminShift = await openCash(admin, { opening: "500", requestKey: randomUUID() });
    await openCash(desk, { opening: "0", requestKey: randomUUID() });
    const plan = await db.membershipPlan.create({
      data: { gymId: gym2.id, name: "Mensual", durationDays: 30, price: "100.00" },
    });
    const membership = async (code: string, basePrice: string | null) => {
      const customer = await db.customer.create({
        data: { gymId: gym2.id, code, firstName: "Socio", lastName: code, phone: "55555555" },
      });
      const id = await requestMembership(admin, {
        customerId: customer.id,
        planId: plan.id,
        startDate: today,
        requestKey: randomUUID(),
      });
      await db.membership.update({ where: { id }, data: { basePrice } });
      return id;
    };
    const pay = (ctx: typeof admin, membershipId: string, method: "CASH" | "TRANSFER") =>
      recordPayment(
        ctx,
        { membershipId, method, reference: method === "CASH" ? "" : "bank-ref", requestKey: randomUUID() },
        method === "CASH" ? undefined : png,
      );
    // Membresías: descuento de 20, sin precio base (cuenta 0) y una que se anula.
    await pay(admin, await membership("M1", "120.00"), "CASH");
    await decidePayment(admin, {
      id: await pay(desk, await membership("M2", null), "TRANSFER"),
      decision: "CONFIRMED",
    });
    const voided = await pay(desk, await membership("M3", "100.00"), "CASH");
    await pay(desk, await membership("M4", "100.00"), "TRANSFER"); // pendiente: fuera de los totales
    const product = (sku: string, price: string) =>
      db.product.create({
        data: { gymId: gym2.id, sku, name: `Producto ${sku}`, category: "Test", cost: "0.10", price, stock: 50 },
      });
    const water = await product("AGUA", "2.50"),
      bar = await product("BARRA", "7.00");
    const sell = async (ctx: typeof admin, method: "CASH" | "TRANSFER", items: { id: string; quantity: number }[]) => {
      const current = await db.product.findMany({ where: { id: { in: items.map((i) => i.id) } } });
      return createSale(
        ctx,
        {
          method,
          received: method === "CASH",
          reference: method === "CASH" ? "" : "bank-sale",
          requestKey: randomUUID(),
          items: items.map((i) => ({ ...i, productId: i.id, version: current.find((p) => p.id === i.id)!.version })),
        },
        method === "CASH" ? undefined : png,
      );
    };
    const cashSale = await sell(desk, "CASH", [
      { id: water.id, quantity: 3 },
      { id: bar.id, quantity: 1 },
    ]);
    await decideSalePayment(admin, {
      id: await sell(admin, "TRANSFER", [{ id: bar.id, quantity: 2 }]),
      decision: "CONFIRMED",
    });
    await sell(desk, "TRANSFER", [{ id: water.id, quantity: 1 }]); // pendiente
    const salePayment = await db.salePayment.findUniqueOrThrow({
      where: { saleId: cashSale },
      include: { sale: { include: { items: true } } },
    });
    const waterLine = salePayment.sale.items.find((i) => i.productId === water.id)!;
    const compensation = (
      source: "MEMBERSHIP" | "SALE",
      sourceId: string,
      kind: "VOID" | "REFUND",
      amount: string,
    ) => ({
      source,
      sourceId,
      kind,
      amount,
      revision: 0,
      requestKey: randomUUID(),
      acknowledged: true as const,
      reason: "Reintegro de prueba de equivalencia",
    });
    await compensatePayment(admin, {
      ...compensation("SALE", salePayment.id, "REFUND", "2.50"),
      items: [{ saleItemId: waterLine.id, quantity: 1 }],
      restock: true,
    });
    await compensatePayment(admin, compensation("MEMBERSHIP", voided, "VOID", "100.00"));

    const sorted = <T>(list: T[], key: (item: T) => string) => [...list].sort((a, b) => key(a).localeCompare(key(b)));
    const normalize = (
      input: Omit<Awaited<ReturnType<typeof getCommercialReport>>, "previous"> & { previous?: unknown },
    ) => {
      const report = { ...input };
      delete report.previous; // solo existe en el reporte nuevo (comparación del período anterior)
      return {
        ...report,
        shifts: sorted(report.shifts, (s) => s.id),
        employees: sorted(report.employees, (e) => e.name),
        products: sorted(report.products, (p) => p.name),
      };
    };
    const filters = [
      {},
      { method: "CASH" },
      { method: "TRANSFER" },
      { employee: desk.user.id },
      { employee: "foreign" },
      { q: "Beto" },
      { q: "beto recep" },
      { q: adminShift.slice(0, 12) },
      { q: salePayment.id },
      { q: "%" },
      { q: "_" },
      { page: 2 },
    ];
    // El período anterior (misma duración) coincide con pedir ese tramo por separado, con los mismos filtros.
    const yesterday = new Date(new Date(`${today}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
    for (const input of [{}, { method: "CASH" }, { employee: desk.user.id }]) {
      const now = await getCommercialReport(admin, today, today, input);
      const before = await getCommercialReport(admin, yesterday, yesterday, input);
      assert.equal(now.previous.total, before.total, JSON.stringify(input));
      assert.equal(now.previous.movements, before.rowCount, JSON.stringify(input));
      assert.equal(now.previous.visits, before.visits, JSON.stringify(input));
    }
    const fresh = await getCommercialReport(admin, today, today);
    assert.equal(fresh.rowCount, 7);
    assert.equal(fresh.discounts, "20.00");
    assert.equal(fresh.refunds, "102.50");
    assert.ok(fresh.products.some((p) => p.name === "Producto AGUA" && p.quantity === 2));
    // Inicio suma ingresos por día con los mismos movimientos que Reportes.
    const { getHomeOverview } = await import("../src/services/home-overview");
    const home = await getHomeOverview(admin);
    assert.equal(home.income, fresh.total);
    assert.equal(home.days.find((d) => d.date === today)?.income, fresh.total);
    for (const input of filters)
      assert.deepEqual(
        normalize(await getCommercialReport(admin, today, today, input)),
        normalize(await legacyCommercialReport(admin, today, today, input)),
        JSON.stringify(input),
      );
    assert.deepEqual(
      normalize(await getCommercialReport(desk, today, today)),
      normalize(await legacyCommercialReport(desk, today, today)),
      "STAFF",
    );
    // Página 1 contra el reporte con 503 filas del primer gimnasio: mismo orden estable.
    for (const page of [1, 2, 21])
      assert.deepEqual(
        normalize(await getCommercialReport(ctx, "2020-01-01", "2020-01-01", { page })),
        normalize(await legacyCommercialReport(ctx, "2020-01-01", "2020-01-01", { page })),
      );
  });
});
