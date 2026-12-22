import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createSessionToken, SESSION_COOKIE } from "../../src/lib/auth/tokens";

test.skip(!process.env.TEST_DATABASE_URL, "Requiere PostgreSQL temporal del runner.");

test("página pública: apagada por defecto, ADMIN la publica y solo muestra datos publicados y planes activos", async ({
  page,
  browser,
  baseURL,
}) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toBe("/mastergym_test");
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const gymId = randomUUID();
  const userId = randomUUID();
  const secret = `Secreta${randomUUID().slice(0, 6)}`;
  try {
    await db.query('INSERT INTO "Gym" (id,slug,name,whatsapp,"updatedAt") VALUES ($1::text,$1::text,$2,$3,now())', [
      gymId,
      "Gimnasio Pública",
      "55123456",
    ]);
    await db.query(
      'INSERT INTO "User" (id,"gymId",email,name,role,"passwordHash","updatedAt") VALUES ($1,$2,$3,$4,\'ADMIN\',$5,now())',
      [userId, gymId, `${userId}@example.test`, "Admin", "disabled-test"],
    );
    const session = createSessionToken();
    await db.query(
      'INSERT INTO "Session" (id,"gymId","userId","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,now()+interval \'1 hour\')',
      [randomUUID(), gymId, userId, session.tokenHash],
    );
    await db.query(
      'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"isActive","updatedAt") VALUES ($1,$2,$3,30,1234.50,true,now()),($4,$2,$5,30,99,false,now())',
      [randomUUID(), gymId, "Mensual Visible", randomUUID(), "Plan Oculto"],
    );
    await db.query(
      'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
      [randomUUID(), gymId, `MG-${randomUUID().slice(0, 8)}`, secret, "Socio", "55550001", randomUUID()],
    );

    const anonymous = await browser.newContext({ baseURL });
    // Apagada por defecto: no existe para el público.
    expect((await anonymous.request.get(`/g/${gymId}`)).status()).toBe(404);
    expect((await anonymous.request.get("/g/no-existe")).status()).toBe(404);

    await page
      .context()
      .addCookies([
        { name: SESSION_COOKIE, value: session.token, url: baseURL!, httpOnly: true, sameSite: "Lax" as const },
      ]);
    await page.goto("/configuracion");
    await page.getByRole("button", { name: "Editar" }).nth(2).click();
    const form = page.locator("form").filter({ has: page.locator('input[value="public-page"]') });
    // React restablece el formulario tras cada envío: se llenan todos los campos en cada intento.
    const fillForm = async (map: string) => {
      await form.getByLabel("Publicar la página").check();
      await form.getByLabel("Descripción corta").fill("Entrena con acompañamiento real.");
      await form.getByLabel("Dirección").fill("6a avenida 1-23, zona 1");
      await form.getByLabel("Horario (una línea por día o grupo de días)").fill("Lunes a viernes 5:00 a 21:00");
      await form.getByLabel("Enlace del mapa (https://…)").fill(map);
    };
    await fillForm("http://inseguro.example/mapa");
    await form.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(form.getByRole("alert")).toBeVisible();
    expect((await anonymous.request.get(`/g/${gymId}`)).status()).toBe(404);
    await fillForm("https://maps.example/lugar");
    await form.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Publicada")).toBeVisible();

    const publicPage = await anonymous.newPage();
    const response = await publicPage.goto(`/g/${gymId}`);
    expect(response?.status()).toBe(200);
    await expect(publicPage.getByRole("heading", { level: 1, name: "Gimnasio Pública" })).toBeVisible();
    await expect(publicPage.getByText("Entrena con acompañamiento real.")).toBeVisible();
    await expect(publicPage.getByRole("heading", { name: "Mensual Visible" })).toBeVisible();
    await expect(publicPage.getByText("Q 1,234.50", { exact: true })).toBeVisible();
    await expect(publicPage.locator(".public-hours")).toHaveText("Lunes a viernes 5:00 a 21:00");
    await expect(publicPage.getByRole("link", { name: "Ver en el mapa" })).toHaveAttribute(
      "href",
      "https://maps.example/lugar",
    );
    await expect(publicPage.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/50255123456\?text=/,
    );
    await publicPage.screenshot({ path: "test-results/public-page.png", fullPage: true });
    const html = await publicPage.content();
    expect(html).not.toContain("Plan Oculto");
    expect(html).not.toContain(secret);
    expect(html).not.toContain("55550001");
    // Es la única parte pública que se puede indexar; el panel sigue con noindex.
    await expect(publicPage.locator('meta[name="robots"]')).toHaveAttribute("content", /index, follow/);
    const audit = await db.query('SELECT action, metadata FROM "AuditLog" WHERE "gymId"=$1 AND action=$2', [
      gymId,
      "PUBLIC_PAGE_UPDATED",
    ]);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].metadata).toEqual({ enabled: true });

    // SEO: el mismo precio en la página, el JSON-LD y llms.txt; canónica, robots y sitemap.
    const stored = (await db.query('SELECT price FROM "MembershipPlan" WHERE "gymId"=$1 AND "isActive"', [gymId]))
      .rows[0].price as string;
    expect(stored).toBe("1234.50");
    const ld = JSON.parse((await publicPage.locator('script[type="application/ld+json"]').textContent())!);
    expect(ld["@type"]).toBe("ExerciseGym");
    expect(ld.makesOffer).toHaveLength(1);
    expect(ld.makesOffer[0]).toMatchObject({ price: stored, priceCurrency: "GTQ" });
    expect(ld).not.toHaveProperty("aggregateRating");
    await expect(publicPage.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/g/${gymId}$`));
    await expect(publicPage.getByRole("heading", { name: "Preguntas frecuentes" })).toBeVisible();
    await expect(publicPage.getByText("Mensual Visible: Q 1,234.50 por 30 días")).toBeVisible();
    const llms = await anonymous.request.get(`/g/${gymId}/llms.txt`);
    expect(llms.status()).toBe(200);
    expect(llms.headers()["content-type"]).toContain("text/plain");
    const llmsText = await llms.text();
    expect(llmsText).toContain("- Mensual Visible: Q 1,234.50 por 30 días");
    expect(llmsText).not.toContain("Plan Oculto");
    expect(llmsText).not.toContain(secret);
    const robots = await (await anonymous.request.get("/robots.txt")).text();
    expect(robots).toMatch(/Allow: \/g\//);
    expect(robots).toMatch(/Disallow: \/\r?\n/);
    expect(await (await anonymous.request.get("/sitemap.xml")).text()).toContain(`/g/${gymId}`);

    // Apagarla la vuelve a ocultar.
    await db.query('UPDATE "Gym" SET "publicPageEnabled"=false WHERE id=$1', [gymId]);
    expect((await anonymous.request.get(`/g/${gymId}`)).status()).toBe(404);
    expect((await anonymous.request.get(`/g/${gymId}/llms.txt`)).status()).toBe(404);
    expect(await (await anonymous.request.get("/sitemap.xml")).text()).not.toContain(`/g/${gymId}`);
    await anonymous.close();
  } finally {
    await db.query('DELETE FROM "AuditLog" WHERE "gymId"=$1', [gymId]);
    await db.query('DELETE FROM "Session" WHERE "gymId"=$1', [gymId]);
    await db.query('DELETE FROM "Customer" WHERE "gymId"=$1', [gymId]);
    await db.query('DELETE FROM "MembershipPlan" WHERE "gymId"=$1', [gymId]);
    await db.query('DELETE FROM "User" WHERE "gymId"=$1', [gymId]);
    await db.query('DELETE FROM "Gym" WHERE id=$1', [gymId]);
    await db.end();
  }
});
