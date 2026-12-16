import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
