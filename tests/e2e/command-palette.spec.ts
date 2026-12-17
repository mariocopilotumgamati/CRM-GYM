import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const suffix = randomUUID().slice(0, 8);
test.afterAll(() => db.end());

test("paleta Ctrl+K: busca un socio, navega con teclado, cambia tema y cabe en móvil", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const id = `cmd-${suffix}`;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,whatsapp,"communicationConsent","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$6,true,now())',
    [id, gym, `MG-${id.toUpperCase()}`, "Paloma", "Comando", "55667788"],
  );
  await db.query(
    `INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"communicationConsent","createdAt","updatedAt") VALUES ($1,$2,$3,'Previo','Comando','55667789',false,date_trunc('month', now()) - interval '1 month' + interval '12 hours',now())`,
    [`old-${suffix}`, gym, `MG-OLD-${suffix.toUpperCase()}`],
  );
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
    await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    await expect(page.locator(".metric-card").first()).toBeVisible();
    await expect(
      page.locator(".metric-card", { hasText: "Clientes nuevos del mes" }).locator(".metric-change"),
    ).toContainText(/%.*vs/);
    await page.screenshot({ path: "test-results/premium-inicio-claro.png" });

    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "Paleta de comandos" });
    await expect(palette).toBeVisible();
    await palette.getByRole("combobox").fill("paloma comando");
    await expect(palette.getByRole("option", { name: /^Paloma Comando/ })).toBeVisible();
    await expect(palette.getByRole("option", { name: /Enviar WhatsApp a Paloma Comando/ })).toBeVisible();
    await page.screenshot({ path: "test-results/premium-paleta.png" });
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/clientes/${id}$`));

    await page.keyboard.press("Control+k");
    await palette.getByRole("combobox").fill("tema");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.goto("/dashboard");
    await expect(page.locator(".metric-card").first()).toBeVisible();
    await page.screenshot({ path: "test-results/premium-inicio-oscuro.png", animations: "disabled" });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Buscar o ejecutar un comando" }).click();
    await expect(palette).toBeVisible();
    await page.screenshot({ path: "test-results/premium-paleta-movil.png", animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  } finally {
    await db.query('DELETE FROM "Customer" WHERE id = ANY($1)', [[id, `old-${suffix}`]]);
  }
});
