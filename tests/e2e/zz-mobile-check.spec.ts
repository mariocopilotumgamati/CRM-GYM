// TEMPORAL: verificación visual económica (cero scroll horizontal + 4 capturas).
import { test } from "@playwright/test";
import path from "node:path";
import { writeFileSync } from "node:fs";

test.skip(process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL, "Solo con --simple-ui.");
const out = process.env.MOBILE_OUT ?? path.resolve("test-results");
const ROUTES = [
  "/dashboard",
  "/ventas",
  "/mensajes",
  "/clientes",
  "/cobranza",
  "/caja",
  "/pagos",
  "/gastos",
  "/reportes",
  "/inventario",
  "/planes",
  "/empleados",
  "/configuracion",
];

test("sin scroll horizontal y capturas clave", async ({ page }) => {
  test.setTimeout(240_000);
  const report: Record<string, number> = {};
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await page.waitForURL(/dashboard/);
  const shots: Record<string, string> = { "/dashboard": "inicio", "/ventas": "vender", "/mensajes": "whatsapp" };
  for (const theme of ["light", "dark"]) {
    await page.evaluate((v) => localStorage.setItem("theme", v), theme);
    for (const route of ROUTES) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      report[`${theme}${route}`] = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (theme === "light" && shots[route])
        await page.screenshot({ path: path.join(out, `p3-${shots[route]}-390.png`) });
    }
  }
  await page.evaluate(() => localStorage.setItem("theme", "light"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/reportes");
  await page.waitForLoadState("networkidle");
  report["desktop/reportes"] = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.locator(".fin-summary").screenshot({ path: path.join(out, "p3-reportes-1440.png") });
  await page.goto("/inventario");
  await page.waitForLoadState("networkidle");
  await page.locator(".page-heading").screenshot({ path: path.join(out, "p3-productos-1440.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.locator(".page-heading").screenshot({ path: path.join(out, "p3-productos-390.png") });
  report["mobile/inventario"] = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  writeFileSync(path.join(out, "p3-report.json"), JSON.stringify(report, null, 1));
});
