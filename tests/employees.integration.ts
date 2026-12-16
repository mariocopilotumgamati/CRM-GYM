import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "../src/lib/security/password";
test("empleados: permisos, sesiones, historial y último administrador", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { saveEmployee } = await import("../src/services/employees");
  const { authenticate } = await import("../src/lib/auth/service");
  const { resolveSessionToken } = await import("../src/lib/auth/resolver");
  const { openCash, closeCash } = await import("../src/services/cash");
  const secret = randomBytes(24).toString("hex"),
    replacement = randomBytes(24).toString("hex");
  const gym = await db.gym.create({ data: { slug: `employees-${randomUUID()}`, name: "Employees isolated test" } });
  const admin = await db.user.create({
    data: {
      gymId: gym.id,
      email: "admin@example.test",
      name: "Administrator",
      role: "ADMIN",
      passwordHash: await hashPassword(secret),
    },
  });
  const ctx = { gym, user: admin, sessionId: "test" };
  const create = { mode: "create", name: "Reception", email: "staff@example.test", role: "STAFF", password: secret };
  await t.test("creates only in tenant and rejects STAFF and duplicate email", async () => {
    await assert.rejects(saveEmployee({ ...ctx, user: { ...admin, role: "STAFF" } }, create));
    await saveEmployee(ctx, create);
    await assert.rejects(saveEmployee(ctx, create));
    assert.equal(await db.user.count({ where: { gymId: gym.id, email: create.email } }), 1);
  });
  const staff = await db.user.findFirstOrThrow({ where: { gymId: gym.id, email: create.email } });
  const staffCtx = { ...ctx, user: staff };
  await t.test("password reset revokes sessions, rejects old password and keeps secrets out of audit", async () => {
    const login = await authenticate({ gymSlug: gym.slug, email: staff.email, password: secret });
    const current = await db.user.findUniqueOrThrow({ where: { id: staff.id } });
    await saveEmployee(ctx, {
      mode: "password",
      id: staff.id,
      updatedAt: current.updatedAt.toISOString(),
      password: replacement,
    });
    assert.equal(await resolveSessionToken(login.token), null);
    await assert.rejects(authenticate({ gymSlug: gym.slug, email: staff.email, password: secret }));
    assert.ok(await authenticate({ gymSlug: gym.slug, email: staff.email, password: replacement }));
    assert.ok(await authenticate({ email: staff.email, password: replacement }));
    const audits = JSON.stringify(await db.auditLog.findMany({ where: { gymId: gym.id } }));
    assert.ok(!audits.includes(replacement) && !audits.includes(secret) && !audits.includes("scrypt$"));
  });
  await t.test("editing is tenant scoped, rejects stale forms and blocks deactivation with open shift", async () => {
    const row = await db.user.findUniqueOrThrow({ where: { id: staff.id } });
    const edit = {
      mode: "edit",
      id: row.id,
      updatedAt: row.updatedAt.toISOString(),
      name: "Updated reception",
      email: row.email,
      role: "STAFF",
      isActive: true,
    };
    await assert.rejects(saveEmployee({ ...ctx, gym: { ...gym, id: "foreign" } }, edit));
    await saveEmployee(ctx, edit);
    await assert.rejects(saveEmployee(ctx, edit));
    const shift = await openCash(staffCtx, { opening: "0.00", requestKey: randomUUID() });
    const changed = await db.user.findUniqueOrThrow({ where: { id: staff.id } });
    await assert.rejects(saveEmployee(ctx, { ...edit, updatedAt: changed.updatedAt.toISOString(), isActive: false }));
    await closeCash(staffCtx, { id: shift, counted: "0.00", note: "" });
    await saveEmployee(ctx, { ...edit, updatedAt: changed.updatedAt.toISOString(), isActive: false });
    await assert.rejects(authenticate({ gymSlug: gym.slug, email: staff.email, password: replacement }));
    assert.equal(await db.cashShift.count({ where: { actorId: staff.id } }), 1);
    assert.ok(
      await verifyPassword(replacement, (await db.user.findUniqueOrThrow({ where: { id: staff.id } })).passwordHash),
    );
  });
  await t.test("concurrent changes cannot remove the last active administrator", async () => {
    const row = await db.user.findUniqueOrThrow({ where: { id: admin.id } });
    const edit = {
      mode: "edit",
      id: row.id,
      updatedAt: row.updatedAt.toISOString(),
      name: row.name,
      email: row.email,
      role: "STAFF",
      isActive: true,
    };
    await assert.rejects(saveEmployee(ctx, edit));
    const id = await saveEmployee(ctx, { ...create, email: "second@example.test", role: "ADMIN" });
    const second = await db.user.findUniqueOrThrow({ where: { id } });
    const results = await Promise.allSettled([
      saveEmployee(ctx, edit),
      saveEmployee(
        { ...ctx, user: second },
        { ...edit, id, updatedAt: second.updatedAt.toISOString(), name: second.name, email: second.email },
      ),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await db.user.count({ where: { gymId: gym.id, role: "ADMIN", isActive: true } }), 1);
  });
});
