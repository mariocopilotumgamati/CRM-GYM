import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
test("gym lock: bounded wait, clear BUSY error, nothing written and a safe retry", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { lockGym } = await import("../src/lib/tenant-lock");
  const { changeQr } = await import("../src/services/access");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Lock test" } }),
    other = await db.gym.create({ data: { slug: randomUUID(), name: "Other lock test" } });
  const user = await db.user.create({
    data: { gymId: gym.id, name: "Test", email: "test@example.test", role: "ADMIN", passwordHash: "disabled" },
  });
  const ctx = { gym, user, sessionId: "test" };
  const customer = await db.customer.create({
    data: { gymId: gym.id, code: randomUUID().slice(0, 20), firstName: "Lock", lastName: "Test", phone: "55555555" },
  });
  t.after(async () => {
    await db.auditLog.deleteMany({ where: { gymId: gym.id } });
    await db.customer.deleteMany({ where: { gymId: gym.id } });
    await db.user.deleteMany({ where: { gymId: gym.id } });
    await db.gym.deleteMany({ where: { id: { in: [gym.id, other.id] } } });
  });
  // Una operación lenta retiene el candado más que la espera permitida.
  const holder = db.$transaction(
    async (tx) => {
      await lockGym(tx, gym.id);
      await tx.$executeRaw`SELECT pg_sleep(4.8)`;
    },
    { timeout: 15000 },
  );
  await new Promise((resolve) => setTimeout(resolve, 300));
  const started = Date.now();
  // Otro gimnasio no espera: el candado es por tenant.
  await db.$transaction((tx) => lockGym(tx, other.id));
  assert.ok(Date.now() - started < 1500, "otro gimnasio no debe esperar");
  await assert.rejects(changeQr(ctx, customer.id, 0, "ISSUE"), { code: "BUSY", status: 503 });
  const waited = Date.now() - started;
  assert.ok(waited >= 3500 && waited < 4900, `espera acotada (${waited} ms)`);
  let row = await db.customer.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(row.qrVersion, 0);
  assert.equal(row.qrToken, null);
  assert.equal(await db.auditLog.count({ where: { gymId: gym.id, action: "QR_ISSUE" } }), 0);
  await holder;
  // Reintento después de liberar: se aplica una sola vez.
  await changeQr(ctx, customer.id, 0, "ISSUE");
  await assert.rejects(changeQr(ctx, customer.id, 0, "ISSUE"), { code: "CONFLICT" });
  row = await db.customer.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(row.qrVersion, 1);
  assert.ok(row.qrToken);
  assert.equal(await db.auditLog.count({ where: { gymId: gym.id, action: "QR_ISSUE" } }), 1);
  // lock_timeout es local a la transacción: no queda en la conexión del pool.
  const [setting] = await db.$queryRaw<{ lock_timeout: string }[]>`SHOW lock_timeout`;
  assert.equal(setting.lock_timeout, "0");
});

test("access load: check-ins of different members do not wait for a slow gym operation", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { lockGym } = await import("../src/lib/tenant-lock");
  const { registerAccess } = await import("../src/services/access");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Access load" } });
  const user = await db.user.create({
    data: { gymId: gym.id, name: "Desk", email: "desk@example.test", role: "STAFF", passwordHash: "disabled" },
  });
  const ctx = { gym, user, sessionId: "test" };
  const plan = await db.membershipPlan.create({
    data: { gymId: gym.id, name: "Mensual", durationDays: 30, price: "100.00" },
  });
  const today = new Date(`${todayGuatemala()}T00:00:00Z`);
  const members = 20;
  const codes: string[] = [];
  for (let i = 0; i < members; i++) {
    const code = `LOAD${i}`;
    const customer = await db.customer.create({
      data: { gymId: gym.id, code, firstName: "Carga", lastName: String(i), phone: "55555555" },
    });
    await db.membership.create({
      data: {
        gymId: gym.id,
        customerId: customer.id,
        planId: plan.id,
        planName: plan.name,
        appliedPrice: plan.price,
        startDate: today,
        endDate: new Date(today.getTime() + 29 * 86400000),
        status: "ACTIVE",
        requestKey: randomUUID(),
      },
    });
    codes.push(code);
  }
  const checkIn = async (code: string) => {
    const started = Date.now();
    const result = await registerAccess(ctx, { source: "MANUAL", value: code, requestKey: randomUUID() });
    return { ms: Date.now() - started, allowed: result.allowed, duplicate: result.duplicate };
  };
  const percentile = (values: number[], p: number) =>
    [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.ceil((p / 100) * values.length) - 1)];
  const summary = (label: string, rows: { ms: number }[], total: number) => ({
    label,
    total,
    p50: percentile(
      rows.map((r) => r.ms),
      50,
    ),
    p95: percentile(
      rows.map((r) => r.ms),
      95,
    ),
  });

  // Sin contención: 20 entradas simultáneas.
  let started = Date.now();
  const free = await Promise.all(codes.map(checkIn));
  const idle = summary("sin contención", free, Date.now() - started);
  assert.ok(free.every((r) => r.allowed && !r.duplicate));

  // Con contención: otra operación del gimnasio retiene su candado 2 s (venta, cierre, importación...).
  const holder = db.$transaction(
    async (tx) => {
      await lockGym(tx, gym.id);
      await tx.$executeRaw`SELECT pg_sleep(2)`;
    },
    { timeout: 15000 },
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  started = Date.now();
  // Otra visita de los mismos socios: más de un minuto después no aplica; aquí cuenta como duplicado permitido.
  const busy = await Promise.all(codes.map(checkIn));
  const contended = summary("con operación lenta", busy, Date.now() - started);
  await holder;
  assert.ok(busy.every((r) => r.allowed));
  console.log(`MEDICIÓN entradas: ${JSON.stringify([idle, contended])}`);
  assert.equal(await db.attendance.count({ where: { gymId: gym.id } }), members);
  assert.ok(contended.p95 < 1000, `las entradas no deben esperar al candado del gimnasio (p95 ${contended.p95} ms)`);
});

test("check-in still waits for an uncommitted change to that member and decides with the new state", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { registerAccess } = await import("../src/services/access");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Access races" } });
  const user = await db.user.create({
    data: { gymId: gym.id, name: "Desk", email: "races@example.test", role: "STAFF", passwordHash: "disabled" },
  });
  const ctx = { gym, user, sessionId: "test" };
  const plan = await db.membershipPlan.create({
    data: { gymId: gym.id, name: "Mensual", durationDays: 30, price: "100.00" },
  });
  const today = new Date(`${todayGuatemala()}T00:00:00Z`);
  const member = async (code: string) => {
    const customer = await db.customer.create({
      data: {
        gymId: gym.id,
        code,
        firstName: "Race",
        lastName: code,
        phone: "55555555",
        qrToken: randomBytes(32).toString("base64url"),
      },
    });
    const membership = await db.membership.create({
      data: {
        gymId: gym.id,
        customerId: customer.id,
        planId: plan.id,
        planName: plan.name,
        appliedPrice: plan.price,
        startDate: today,
        endDate: today,
        status: "ACTIVE",
        requestKey: randomUUID(),
      },
    });
    return { customer, membership };
  };
  /** Aplica un cambio sin confirmarlo, lanza la entrada mientras tanto y confirma 600 ms después. */
  const during = async (
    change: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<unknown>,
    scan: () => ReturnType<typeof registerAccess>,
  ) => {
    let applied!: () => void;
    const ready = new Promise<void>((resolve) => (applied = resolve));
    const writer = db.$transaction(async (tx) => {
      await change(tx);
      applied();
      await tx.$executeRaw`SELECT pg_sleep(0.6)`;
    });
    await ready;
    const started = Date.now();
    const outcome = scan().then(
      (result) => ({ result, ms: Date.now() - started }),
      (error: { code?: string }) => ({ error, ms: Date.now() - started }),
    );
    await writer;
    return outcome;
  };

  const cancelled = await member("CANCEL");
  const denied = await during(
    (tx) => tx.membership.update({ where: { id: cancelled.membership.id }, data: { status: "CANCELLED" } }),
    () => registerAccess(ctx, { source: "MANUAL", value: "CANCEL", requestKey: randomUUID() }),
  );
  assert.ok("result" in denied && !denied.result.allowed, "una membresía cancelada en curso no autoriza");
  assert.ok(denied.ms >= 400, `esperó la cancelación (${denied.ms} ms)`);

  const rotated = await member("ROTATE");
  const revoked = await during(
    (tx) =>
      tx.customer.update({
        where: { id: rotated.customer.id },
        data: { qrToken: randomBytes(32).toString("base64url") },
      }),
    () => registerAccess(ctx, { source: "QR", value: `MG1:${rotated.customer.qrToken}`, requestKey: randomUUID() }),
  );
  assert.ok("error" in revoked && revoked.error.code === "INVALID_ACCESS", "el QR rotado deja de servir");

  const archived = await member("ARCHIVE");
  const gone = await during(
    (tx) => tx.customer.update({ where: { id: archived.customer.id }, data: { isActive: false } }),
    () => registerAccess(ctx, { source: "MANUAL", value: "ARCHIVE", requestKey: randomUUID() }),
  );
  assert.ok("error" in gone && gone.error.code === "INVALID_ACCESS", "un socio archivado no entra");
  assert.equal(await db.attendance.count({ where: { gymId: gym.id } }), 0);
});
