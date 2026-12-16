import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
test("operator licensing creates isolated gyms and audits renew/suspend/resume without deletion", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const slug = `license-${randomUUID()}`;
  const env = {
    ...process.env,
    PROVISION_ADMIN_EMAIL: "operator@example.test",
    PROVISION_ADMIN_PASSWORD: randomUUID(),
  };
  const run = (args: string[]) =>
    spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/manage-gym.ts", ...args], {
      env,
      windowsHide: true,
      stdio: "pipe",
    }).status;
  assert.equal(run(["create", slug, "Test gym", "2099-12-31"]), 0);
  const gym = await db.gym.findUniqueOrThrow({ where: { slug } });
  assert.equal(gym.licenseUntil!.toISOString(), "2100-01-01T06:00:00.000Z");
  assert.equal(await db.user.count({ where: { gymId: gym.id, role: "ADMIN" } }), 1);
  assert.notEqual(run(["create", slug, "Duplicate", "2099-12-31"]), 0);
  assert.equal(run(["suspend", slug]), 0);
  assert.equal((await db.gym.findUniqueOrThrow({ where: { slug } })).isActive, false);
  assert.equal(run(["resume", slug]), 0);
  assert.equal(run(["renew", slug, "2100-12-31"]), 0);
  assert.notEqual(run(["renew", slug, "2099-12-31"]), 0);
  assert.equal(run(["list"]), 0);
  const before = (await db.user.findFirstOrThrow({ where: { gymId: gym.id } })).passwordHash;
  const reset = (args: string[], password: string) =>
    spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/manage-gym.ts", ...args], {
      env: { ...env, PROVISION_ADMIN_PASSWORD: password },
      windowsHide: true,
      stdio: "pipe",
    }).status;
  assert.notEqual(reset(["reset-admin", slug, "operator@example.test"], "corta"), 0);
  assert.notEqual(reset(["reset-admin", slug, "nadie@example.test"], randomUUID()), 0);
  assert.equal(reset(["reset-admin", slug, "operator@example.test", "nuevo@example.test"], randomUUID()), 0);
  const after = await db.user.findFirstOrThrow({ where: { gymId: gym.id } });
  assert.notEqual(after.passwordHash, before);
  assert.equal(after.email, "nuevo@example.test");
  assert.equal(await db.auditLog.count({ where: { gymId: gym.id, action: "ADMIN_ACCESS_RESET" } }), 1);
  assert.equal(await db.auditLog.count({ where: { gymId: gym.id } }), 5);
  assert.equal(await db.user.count({ where: { gymId: gym.id } }), 1);
});
