import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Pool } from "pg";

test.skip(process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL, "Se ejecuta con test:integration -- --simple-ui.");
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const id = `mob-${randomUUID().slice(0, 8)}`;
test.beforeAll(async () => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query('INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())', [id, gym, `MG-${id.slice(-6).toUpperCase()}`, "Movil", "Prueba", `5${Math.floor(Math.random() * 1e7)}`.padEnd(8, "0"), randomUUID().replaceAll("-", "")]);
  await db.query(`INSERT INTO "Product" (id,"gymId",sku,name,category,cost,price,stock,"minimumStock") VALUES ($1::text,$2,$1::text,'Agua móvil','Bebidas',3,8,20,2) ON CONFLICT DO NOTHING`, [id, gym]);
});
test.afterAll(async () => { await db.query('DELETE FROM "Product" WHERE id=$1', [id]); await db.query('DELETE FROM "Customer" WHERE id=$1', [id]); await db.end(); });

async function login(page: Page, role: "ADMIN" | "STAFF") {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env[`SEED_${role}_EMAIL`]!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env[`SEED_${role}_PASSWORD`]!);
  await page.getByRole("button", { name: /Iniciar sesión|Ingresar|Entrar/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
}

for (const role of ["ADMIN", "STAFF"] as const) {
  test(`${role}: móvil sin desbordes, con barra inferior y botones táctiles`, async ({ page }) => {
    test.setTimeout(180000);
    await login(page, role);
    const routes = role === "ADMIN" ? ["/dashboard", "/clientes", `/clientes/${id}`, "/clientes/nuevo", "/cobranza", "/pagos", "/inventario", "/ventas", "/caja", "/gastos", "/reportes", "/empleados", "/planes", "/configuracion", "/membresias", "/mensajes", "/cuenta"] : ["/dashboard", "/acceso", "/ventas", "/clientes", `/clientes/nuevo?customer=${id}`, "/cobranza", "/caja", "/cuenta"];
    for (const route of routes) {
      await page.goto(route);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${route} desborda ${overflow}px`).toBeLessThanOrEqual(1);
      await page.screenshot({ path: path.resolve(`test-results/mobile-${role}${route.split("?")[0].replace(id, "detalle").replaceAll("/", "-")}.png`), fullPage: false, animations: "disabled" });
    }
    const bar = page.getByRole("navigation", { name: "Navegación rápida" });
    await expect(bar).toBeVisible();
    for (const link of await bar.getByRole("link").all()) expect((await link.boundingBox())!.height, "alto táctil").toBeGreaterThanOrEqual(44);
    await bar.getByRole("button", { name: "Más" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
}

test("acceso en teléfono: la cámara es el modo principal y el lector queda en una sección aparte", async ({ page }) => {
  await login(page, "STAFF");
  await page.goto("/acceso");
  await expect(page.getByRole("button", { name: "Escanear QR con la cámara" })).toBeVisible();
  await expect(page.getByText("Usar tarjeta, código escrito o búsqueda")).toBeVisible();
  await expect(page.getByLabel("Contenido del QR")).toBeHidden();
  await expect(page.getByRole("button", { name: "Abrir cámara", exact: true })).toHaveCount(0);
  await page.getByText("Usar tarjeta, código escrito o búsqueda").click();
  await expect(page.getByLabel("Contenido del QR")).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/mobile-acceso-camara.png") });
});
