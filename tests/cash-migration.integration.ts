import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { Client } from "pg";

test("la migración de caja corrige el cierre y conserva movimientos históricos", async (t) => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Se requiere la base aislada del ejecutor de integración.");
  const url = new URL(databaseUrl);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.ok(process.env.DATABASE_URL === databaseUrl, "La aplicación debe usar la misma base aislada.");

  const migrations = path.resolve("prisma", "migrations");
  const previousSql = readFileSync(path.join(migrations, "20261124000600_cash", "migration.sql"), "utf8");
  const previousConstraint = previousSql.match(
    /ALTER TABLE "CashShift" ADD CONSTRAINT "cash_state" CHECK \([\s\S]*?\);/,
  )?.[0];
  assert.ok(previousConstraint, "La migración original debe definir cash_state.");
  const migrationSql = readFileSync(path.join(migrations, "20261125000100_cash_balance", "migration.sql"), "utf8");
  const sql = new Client({ connectionString: databaseUrl });
  try {
    await sql.connect();
    // El SQL real de ambas migraciones solo puede resolver las tablas temporales
    // de esta conexión; no modifica el esquema persistente ni sus movimientos.
    await sql.query("SET search_path TO pg_temp");
    await sql.query(`
      CREATE TEMP TABLE "CashShift" (
        id text PRIMARY KEY,
        opening numeric(12,2) NOT NULL,
        expected numeric(12,2),
        counted numeric(12,2),
        difference numeric(12,2),
        "openedAt" timestamptz NOT NULL,
        "closedAt" timestamptz
      ) ON COMMIT PRESERVE ROWS;
      CREATE TEMP TABLE "CashMovement" (
        id text PRIMARY KEY,
        amount numeric(12,2) NOT NULL
      ) ON COMMIT PRESERVE ROWS;
    `);
    await sql.query(previousConstraint);
    await sql.query(`INSERT INTO "CashShift" (id, opening, "openedAt") VALUES ('turno', 10, '2026-11-25T12:00:00Z')`);
    await sql.query(`INSERT INTO "CashMovement" (id, amount) VALUES ('historico', 0)`);

    const closeBelowOpening = `UPDATE "CashShift" SET expected = 9, counted = 9, difference = 0, "closedAt" = '2026-11-25T13:00:00Z' WHERE id = 'turno'`;
    await t.test("reproduce el rechazo del cierre bajo el fondo con la restricción anterior", async () => {
      await assert.rejects(sql.query(closeBelowOpening), { code: "23514", constraint: "cash_state" });
    });

    await t.test("aplica el archivo de migración completo sin alterar el movimiento histórico cero", async () => {
      await sql.query("BEGIN");
      try {
        await sql.query(migrationSql);
        await sql.query("COMMIT");
      } catch (error) {
        await sql.query("ROLLBACK");
        throw error;
      }
      assert.deepEqual((await sql.query(`SELECT id, amount::text FROM "CashMovement"`)).rows, [
        { id: "historico", amount: "0.00" },
      ]);
    });

    await t.test("permite cerrar bajo el fondo y en cero conservando las demás invariantes", async () => {
      await sql.query(closeBelowOpening);
      assert.deepEqual(
        (await sql.query(`SELECT opening::text, expected::text, counted::text, difference::text FROM "CashShift"`))
          .rows,
        [{ opening: "10.00", expected: "9.00", counted: "9.00", difference: "0.00" }],
      );
      for (const invalid of [
        "opening = -1",
        "expected = -1, counted = 0, difference = 1",
        "counted = -1, difference = -10",
        "difference = 1",
        "expected = NULL",
        "counted = NULL",
        "difference = NULL",
        '"closedAt" = NULL',
        '"closedAt" = "openedAt" - interval \'1 second\'',
      ]) {
        await assert.rejects(sql.query(`UPDATE "CashShift" SET ${invalid} WHERE id = 'turno'`), {
          code: "23514",
          constraint: "cash_state",
        });
      }
      await sql.query(`UPDATE "CashShift" SET expected = 0, counted = 0, difference = 0 WHERE id = 'turno'`);
      assert.equal(
        (await sql.query(`SELECT expected::text FROM "CashShift" WHERE id = 'turno'`)).rows[0].expected,
        "0.00",
      );
      await sql.query(
        `INSERT INTO "CashShift" (id, opening, "openedAt") VALUES ('abierto', 0, '2026-11-25T12:00:00Z')`,
      );
      await assert.rejects(sql.query(`UPDATE "CashShift" SET expected = 0 WHERE id = 'abierto'`), {
        code: "23514",
        constraint: "cash_state",
      });
    });

    await t.test("rechaza nuevos importes no positivos y admite un centavo sin borrar históricos", async () => {
      for (const amount of ["0", "-0.01"]) {
        await assert.rejects(sql.query(`INSERT INTO "CashMovement" (id, amount) VALUES ('nuevo', $1)`, [amount]), {
          code: "23514",
          constraint: "cash_movement_positive",
        });
      }
      await sql.query(`INSERT INTO "CashMovement" (id, amount) VALUES ('nuevo', 0.01)`);
      assert.deepEqual((await sql.query(`SELECT id, amount::text FROM "CashMovement" ORDER BY id`)).rows, [
        { id: "historico", amount: "0.00" },
        { id: "nuevo", amount: "0.01" },
      ]);
    });
  } finally {
    await sql.end();
  }
});
