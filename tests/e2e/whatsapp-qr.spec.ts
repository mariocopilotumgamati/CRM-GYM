import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createSessionToken, SESSION_COOKIE } from "../../src/lib/auth/tokens";

test.skip(!process.env.TEST_DATABASE_URL, "Requiere base temporal del runner.");
test.skip(
  !process.env.WHATSAPP_CONFIG_JSON?.includes("qr-browser-test"),
  "Se ejecuta con test:integration -- --qr-whatsapp-browser.",
);
test("paid enrollment queues QR; resend respects Origin and manual PNG remains available", async ({
  page,
  baseURL,
}) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toBe("/mastergym_test");
  expect(process.env.WHATSAPP_SEND_ENABLED).toBe("false");
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const gymId = randomUUID(),
    userId = randomUUID(),
    session = createSessionToken();
  await page.route(/https:\/\/(graph\.facebook\.com|wa\.me)/, (route) => route.abort());
  try {
    await db.query('INSERT INTO "Gym" (id,slug,name,"updatedAt") VALUES ($1,$2,$3,now())', [
      gymId,
      "qr-browser-test",
      "QR browser test",
    ]);
    await db.query(
      'INSERT INTO "User" (id,"gymId",email,name,role,"passwordHash","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
      [userId, gymId, "test@example.test", "Reception", "STAFF", "disabled"],
    );
    await db.query(
      'INSERT INTO "Session" (id,"gymId","userId","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,now()+interval \'1 hour\')',
      [randomUUID(), gymId, userId, session.tokenHash],
    );
    await db.query(
      'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,100,now())',
      [randomUUID(), gymId, "Mensual QR"],
    );
    await page
      .context()
      .addCookies([{ name: SESSION_COOKIE, value: session.token, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
    await page.goto("/clientes/nuevo");
    await page.getByLabel("Primer nombre").fill("Ana");
    await page.getByLabel("Primer apellido").fill("Prueba");
    await page.getByLabel("Teléfono", { exact: true }).fill("55555555");
    await page.getByLabel("WhatsApp (opcional)").fill("55555555");
    await page.getByLabel("Autoriza comunicaciones por WhatsApp").check();
    await page.getByRole("button", { name: /Mensual QR/ }).click();
    await page.getByRole("checkbox", { name: /Confirmo haber recibido/ }).check();
    await page.getByRole("button", { name: "Inscribir y cobrar" }).click();
    await expect(page).toHaveURL(/\/pagos\/[^/]+$/);
    const customerId = (await db.query('SELECT id FROM "Customer" WHERE "gymId"=$1', [gymId])).rows[0].id as string;
    await page.goto(`/clientes/${customerId}`);
    await expect(page.getByRole("heading", { name: "QR por WhatsApp", exact: true })).toBeVisible();
    await expect(page.getByText("En cola; todavía no enviado", { exact: true })).toBeVisible();
    await expect(page.getByText("Envíos deshabilitados: la cola no contacta a WhatsApp.")).toBeVisible();
    const png = await page.request.get(`/api/customers/${customerId}/qr?download=1`);
    expect(png.status()).toBe(200);
    expect(png.headers()["content-type"]).toBe("image/png");
    await page.getByText("Mensaje personalizado").click();
    await expect(page.getByRole("button", { name: "Preparar mensaje", exact: true })).toBeVisible();
    expect(
      (
        await db.query(
          'SELECT count(*)::int AS n FROM "OfficialMessage" WHERE "gymId"=$1 AND "customerId"=$2 AND source=\'QR_WELCOME\'',
          [gymId, customerId],
        )
      ).rows[0].n,
    ).toBe(1);
    await db.query('UPDATE "OfficialMessage" SET status=\'FAILED\' WHERE "gymId"=$1', [gymId]);
    await page.reload();
    await expect(page.getByRole("button", { name: "Reenviar QR", exact: true })).toBeVisible();
    await page.route(`**/clientes/${customerId}`, async (route) => {
      if (route.request().method() === "POST")
        await route.fulfill({
          response: await route.fetch({ headers: { ...route.request().headers(), origin: "https://foreign.example" } }),
        });
      else await route.continue();
    });
    const rejected = page.waitForResponse(
      (response) => response.request().method() === "POST" && response.url().includes(`/clientes/${customerId}`),
    );
    await page.getByRole("button", { name: "Reenviar QR", exact: true }).click();
    await rejected;
    expect(
      (await db.query('SELECT count(*)::int AS n FROM "OfficialMessage" WHERE "gymId"=$1', [gymId])).rows[0].n,
    ).toBe(1);
    await page.unroute(`**/clientes/${customerId}`);
    await page.reload();
    await page.getByRole("button", { name: "Reenviar QR", exact: true }).click();
    await expect(page.getByText("En cola; todavía no enviado", { exact: true })).toBeVisible();
    expect(
      (await db.query('SELECT count(*)::int AS n FROM "OfficialMessage" WHERE "gymId"=$1', [gymId])).rows[0].n,
    ).toBe(2);
    expect(
      (await db.query('SELECT count(*)::int AS n FROM "OfficialMessage" WHERE "gymId"=$1 AND attempts<>0', [gymId]))
        .rows[0].n,
    ).toBe(0);
  } finally {
    for (const table of [
      "OfficialMessage",
      "AuditLog",
      "Payment",
      "Membership",
      "MembershipPlan",
      "Customer",
      "Session",
      "User",
    ])
      await db.query(`DELETE FROM "${table}" WHERE "gymId"=$1`, [gymId]);
    await db.query('DELETE FROM "Gym" WHERE id=$1', [gymId]);
    await db.end();
  }
});
