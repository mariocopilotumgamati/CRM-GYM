import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import sharp from "sharp";
import { createSessionToken, SESSION_COOKIE } from "../../src/lib/auth/tokens";

test.skip(!process.env.TEST_DATABASE_URL, "Requiere PostgreSQL temporal del runner.");

test("gym brand editor, private logo route and tenant session branding", async ({ page, browser, baseURL }) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toBe("/mastergym_test");
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const gymIds: string[] = [];
  const contexts = [];
  async function fixture(name: string, role: "ADMIN" | "STAFF", existingGym?: string) {
    const gymId = existingGym ?? randomUUID(),
      userId = randomUUID();
    if (!existingGym) {
      gymIds.push(gymId);
      await db.query('INSERT INTO "Gym" (id,slug,name,"updatedAt") VALUES ($1,$2,$3,now())', [gymId, gymId, name]);
    }
    await db.query(
      'INSERT INTO "User" (id,"gymId",email,name,role,"passwordHash","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
      [userId, gymId, `${userId}@example.test`, role, role, "disabled-test"],
    );
    const session = createSessionToken();
    await db.query(
      'INSERT INTO "Session" (id,"gymId","userId","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,now()+interval \'1 hour\')',
      [randomUUID(), gymId, userId, session.tokenHash],
    );
    return {
      gymId,
      cookie: { name: SESSION_COOKIE, value: session.token, url: baseURL!, httpOnly: true, sameSite: "Lax" as const },
    };
  }
  try {
    const a = await fixture("Gym A", "ADMIN"),
      b = await fixture("Gym B", "ADMIN"),
      staff = await fixture("Gym A", "STAFF", a.gymId);
    const anonymous = await browser.newContext({ baseURL });
    contexts.push(anonymous);
    expect((await anonymous.request.get("/api/gym/logo")).status()).toBe(401);
    await page.context().addCookies([a.cookie]);
    await page.goto("/configuracion");
    await page.getByRole("button", { name: "Editar" }).first().click();
    const form = page.locator("form").filter({ has: page.locator('input[value="gym-brand"]') });
    const bytes = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#2255aa" } })
      .png()
      .toBuffer();
    await form.getByLabel("Nombre del gimnasio").fill("Gimnasio Azul");
    await form.getByLabel("Color principal").fill("#2255aa");
    await form
      .getByLabel("Logo del gimnasio")
      .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: bytes });
    await form.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.locator(".sidebar-brand .brand")).toHaveAttribute("aria-label", "Gimnasio Azul");
    await expect(page.locator(".sidebar-brand img")).toBeVisible();
    // Claro: el color de la marca; oscuro: el mismo tono aclarado en OKLCH hasta ser legible.
    await expect(page.locator(".workspace")).toHaveCSS("--accent", /^light-dark\(#2255AA, #[0-9A-F]{6}\)$/);
    const logo = await page.request.get(`/api/gym/logo?gymId=${b.gymId}`);
    expect(logo.status()).toBe(200);
    expect(logo.headers()["content-type"]).toBe("image/png");
    expect(logo.headers()["cache-control"]).toBe("private, no-store");
    expect(logo.headers()["x-content-type-options"]).toBe("nosniff");
    // La dirección versionada del menú sí se guarda en el navegador; una versión vieja no.
    const versioned = await page.locator(".sidebar-brand img").getAttribute("src");
    expect(versioned).toMatch(/\/api\/gym\/logo\?v=\d+/);
    expect((await page.request.get(versioned!)).headers()["cache-control"]).toBe(
      "private, max-age=31536000, immutable",
    );
    expect((await page.request.get("/api/gym/logo?v=0")).headers()["cache-control"]).toBe("private, no-store");
    expect(await logo.body()).toEqual(bytes);
    const foreign = await browser.newContext({ baseURL });
    contexts.push(foreign);
    await foreign.addCookies([b.cookie]);
    expect((await foreign.request.get(`/api/gym/logo?gymId=${a.gymId}`)).status()).toBe(404);
    const foreignPage = await foreign.newPage();
    await foreignPage.goto("/dashboard");
    await expect(foreignPage.locator(".sidebar-brand .brand")).toHaveAttribute("aria-label", "Gym B");
    const clerk = await browser.newContext({ baseURL });
    contexts.push(clerk);
    await clerk.addCookies([staff.cookie]);
    expect((await clerk.request.get("/api/gym/logo")).status()).toBe(200);
    const clerkPage = await clerk.newPage();
    await clerkPage.goto("/configuracion");
    await expect(clerkPage).toHaveURL(/\/dashboard$/);
    // A foreign Origin must not mutate through the server action.
    await page.route("**/configuracion", async (route) => {
      if (route.request().method() === "POST")
        await route.fulfill({
          response: await route.fetch({ headers: { ...route.request().headers(), origin: "https://foreign.example" } }),
        });
      else await route.continue();
    });
    await page.getByRole("button", { name: "Editar" }).first().click();
    await form.getByLabel("Nombre del gimnasio").fill("Must not persist");
    const rejected = page.waitForResponse(
      (response) => response.request().method() === "POST" && response.url().includes("/configuracion"),
    );
    await form.getByRole("button", { name: "Guardar", exact: true }).click();
    await rejected;
    expect((await db.query('SELECT name FROM "Gym" WHERE id=$1', [a.gymId])).rows[0].name).toBe("Gimnasio Azul");
    await page.unroute("**/configuracion");
    await page.goto("/configuracion");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => page.locator(".sidebar").evaluate((el) => el.getBoundingClientRect().right))
      .toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "Editar" }).first().click();
    await expect(form.getByLabel("Nombre del gimnasio")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: "test-results/browser/gym-brand-mobile.png", fullPage: true });
    await form.getByLabel("Quitar logo actual").check();
    await form.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.locator('.record-card img[alt="Logo de Gimnasio Azul"]')).toHaveCount(0);
    expect((await page.request.get("/api/gym/logo")).status()).toBe(404);
  } finally {
    for (const context of contexts) await context.close();
    for (const table of ["GymLogo", "AuditLog", "Session", "User"])
      await db.query(`DELETE FROM "${table}" WHERE "gymId"=ANY($1::text[])`, [gymIds]);
    await db.query('DELETE FROM "Gym" WHERE id=ANY($1::text[])', [gymIds]);
    await db.end();
  }
});
