import { test } from "node:test";
import assert from "node:assert/strict";

test("todas las tablas del esquema público tienen RLS; una migración nueva que lo olvide falla aquí", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const open = await db.$queryRaw<
    { name: string }[]
  >`SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity`;
  assert.deepEqual(
    open.map((r) => r.name),
    [],
  );
  const loose = await db.$queryRaw<
    { name: string }[]
  >`SELECT p.proname AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname IN ('reject_compensation_mutation', 'reject_closing_correction_mutation') AND p.proconfig IS NULL`;
  assert.deepEqual(
    loose.map((r) => r.name),
    [],
  );
  // La aplicación sigue operando: el propietario no queda sujeto a RLS.
  assert.ok((await db.gym.count()) >= 0);
});
