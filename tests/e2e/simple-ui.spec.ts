import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

test.skip(process.env.ENABLE_LEGACY_MODULES === "true", "Verifica la interfaz simplificada con módulos desactivados.");

async function login(page: Page, role: "ADMIN" | "STAFF") {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env[`SEED_${role}_EMAIL`]!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env[`SEED_${role}_PASSWORD`]!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
}
const shot = (page: Page, name: string) =>
  page.screenshot({ path: path.resolve(`test-results/simple-${name}.png`), animations: "disabled" });

for (const [role, labels, pages] of [
  [
    "ADMIN",
    [
      "Inicio",
      "Entrada",
      "Vender",
      "Socios",
      "Cobranza",
      "Productos",
      "Planes",
      "Membresías",
      "Pagos",
      "Caja",
      "Gastos",
      "Reportes",
      "Empleados",
      "Ajustes",
    ],
    ["dashboard", "acceso", "ventas", "clientes", "inventario", "configuracion"],
  ],
  ["STAFF", ["Inicio", "Entrada", "Vender", "Socios", "Cobranza", "Mi caja"], ["dashboard", "ventas", "acceso"]],
] as const) {
  test(`${role}: menú reducido y módulos bloqueados`, async ({ page }) => {
    await login(page, role);
    await expect(page.locator("nav.navigation a")).toHaveText([...labels]);
    for (const route of ["/rutinas", "/clases", "/promociones", "/socio/login"]) {
      expect((await page.goto(route))?.status(), route).toBe(404);
    }
    // Las passkeys están activas: sin el origen del sistema la ruta rechaza la solicitud (no responde 404).
    const passkey = await page.request.post("/api/account/passkeys", { data: { action: "start" } });
    expect(passkey.status()).toBe(400);
    if (role === "ADMIN") {
      await page.goto("/dashboard");
      await page.getByRole("button", { name: /Gastos del mes/ }).click();
      await expect(page.getByRole("region", { name: "Detalle de la tarjeta" })).toContainText("Gastos del mes");
      await expect(page.getByRole("region", { name: "Detalle del día" })).toBeVisible();
      await page.getByRole("link", { name: "← Mes anterior" }).click();
      await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(page, "admin-mobile");
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto("/dashboard");
      await page.screenshot({
        path: path.resolve("test-results/simple-admin-full.png"),
        fullPage: true,
        animations: "disabled",
      });
    } else {
      await expect(page.getByRole("button", { name: /Utilidad del mes/ })).toHaveCount(0);
    }
    for (const name of pages) {
      await page.goto(`/${name}`);
      await shot(page, `${role.toLowerCase()}-${name}`);
    }
  });
}
