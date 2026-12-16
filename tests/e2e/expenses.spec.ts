import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createSessionToken, SESSION_COOKIE } from "../../src/lib/auth/tokens";
import { todayGuatemala } from "../../src/lib/membership-rules";

test.skip(!process.env.TEST_DATABASE_URL, "Requiere PostgreSQL temporal del runner.");
test("ADMIN expenses, filters, void, financial CSV and STAFF denial", async ({ page, browser, baseURL }) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toBe("/mastergym_test");
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const gymId = randomUUID();
  const clerk = await browser.newContext({ baseURL });
  try {
    await db.query('INSERT INTO "Gym" (id,slug,name,"updatedAt") VALUES ($1,$2,$3,now())', [
      gymId,
      gymId,
      "Expense browser fixture",
    ]);
    for (const role of ["ADMIN", "STAFF"] as const) {
      const id = randomUUID(),
        session = createSessionToken();
      await db.query(
        'INSERT INTO "User" (id,"gymId",email,name,role,"passwordHash","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
        [id, gymId, `${id}@example.test`, role, role, "disabled"],
      );
      await db.query(
        'INSERT INTO "Session" (id,"gymId","userId","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,now()+interval \'1 hour\')',
        [randomUUID(), gymId, id, session.tokenHash],
      );
      await (role === "ADMIN" ? page.context() : clerk).addCookies([
        { name: SESSION_COOKIE, value: session.token, url: baseURL!, httpOnly: true, sameSite: "Lax" },
      ]);
    }
    await page.goto("/gastos");
    await page.getByRole("button", { name: "Nuevo gasto" }).click();
    const form = page.getByRole("dialog", { name: "Registrar gasto pagado" });
    await form.getByRole("button", { name: "Registrar gasto" }).click();
    await expect(form.getByText("Elige o escribe una categoría.")).toBeVisible();
    await form.getByRole("button", { name: "Servicios", exact: true }).click();
    await form.getByLabel("Descripción").fill("Electricidad de prueba");
    await form.getByLabel("Importe GTQ").fill("12.35");
    await expect(form.getByText("Se registrará Q 12.35 en Servicios")).toBeVisible();
    await form.getByRole("button", { name: "Registrar gasto" }).click();
    await expect(page.getByRole("heading", { name: "Gastos vigentes del período: Q 12.35" })).toBeVisible();
    await page.goto("/dashboard");
    const summary = page.getByRole("region", { name: "Ingresos, gastos y utilidad" });
    await expect(summary).toContainText("Q -12.35");
    const csv = await page.request.get(`/api/reports?view=financial&from=${todayGuatemala()}&to=${todayGuatemala()}`);
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain('"Gastos vigentes","12.35"');
    await page.goto("/reportes");
    await expect(page.getByRole("region", { name: "Ingresos, gastos y utilidad" })).toContainText("Q -12.35");
    await page.goto("/gastos?category=Otra");
    await expect(page.getByRole("heading", { name: "Gastos vigentes del período: Q 0.00" })).toBeVisible();
    await page.goto("/gastos");
    await page.getByText("Anular gasto", { exact: true }).click();
    await page.getByLabel("Motivo (mínimo 10 caracteres)").fill("Registro duplicado de prueba");
    await page.getByRole("button", { name: "Confirmar anulación" }).click();
    await expect(page.getByRole("heading", { name: "Gastos vigentes del período: Q 0.00" })).toBeVisible();
    await page.goto("/gastos?status=voided");
    await expect(page.getByText("Anulado: Registro duplicado de prueba")).toBeVisible();
    expect(
      (await db.query('SELECT count(*)::int AS n FROM "Expense" WHERE "gymId"=$1 AND "voidedAt" IS NOT NULL', [gymId]))
        .rows[0].n,
    ).toBe(1);
    const staffPage = await clerk.newPage();
    await staffPage.goto("/gastos");
    await expect(staffPage).toHaveURL(/\/dashboard$/);
    await expect(staffPage.getByRole("region", { name: "Ingresos, gastos y utilidad" })).toHaveCount(0);
    expect((await clerk.request.get("/api/reports?view=financial")).status()).toBe(403);
  } finally {
    await clerk.close();
    for (const table of ["Expense", "AuditLog", "Session", "User"])
      await db.query(`DELETE FROM "${table}" WHERE "gymId"=$1`, [gymId]);
    await db.query('DELETE FROM "Gym" WHERE id=$1', [gymId]);
    await db.end();
  }
});
