import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.skip(
  process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL,
  "Se ejecuta con test:integration -- --simple-ui.",
);

const routes = [
  "/dashboard",
  "/clientes",
  "/clientes/nuevo",
  "/cobranza",
  "/pagos",
  "/inventario",
  "/ventas",
  "/planes",
  "/caja",
  "/gastos",
  "/reportes",
  "/empleados",
  "/configuracion",
  "/acceso",
  "/membresias",
  "/cuenta",
  "/notificaciones",
  "/mensajes",
];

/** Motor axe-core con las reglas WCAG 2.0/2.1/2.2 A y AA, en claro y oscuro, en escritorio y celular. */
const scan = (page: import("@playwright/test").Page) =>
  new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();

test("axe: sin violaciones WCAG A/AA en login y panel (claro/oscuro, escritorio/celular)", async ({ page }) => {
  test.setTimeout(420000);
  const found = new Map<string, string>();
  const collect = async (where: string) => {
    const { violations } = await scan(page);
    for (const v of violations)
      for (const node of v.nodes)
        found.set(`${v.id} ${node.target.join(" ")}`, `${where} · ${v.id} (${v.impact}) ${node.html.slice(0, 120)}`);
  };

  await page.goto("/login");
  await collect("/login claro");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });

  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.evaluate((value) => {
      if (value === "dark") document.documentElement.dataset.theme = "dark";
      else delete document.documentElement.dataset.theme;
    }, theme);
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      for (const route of routes) {
        await page.goto(route);
        await page.evaluate((value) => {
          if (value === "dark") document.documentElement.dataset.theme = "dark";
        }, theme);
        await expect(page.locator("[aria-busy='true'], .skeleton-page, .ui-skeleton-stack")).toHaveCount(0);
        await page.evaluate(() =>
          Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))),
        );
        await collect(`${theme} ${size.width}px ${route}`);
      }
    }
  }
  expect([...found.values()]).toEqual([]);
});
