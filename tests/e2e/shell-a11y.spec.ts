import { expect, test } from "@playwright/test";

test.skip(
  process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL,
  "Se ejecuta con test:integration -- --simple-ui.",
);

const sizes = [
  { name: "movil", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "escritorio", width: 1440, height: 900 },
] as const;

test("shell e Inicio: sin desplazamiento lateral, foco visible, teclado y áreas táctiles", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });

  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => localStorage.setItem("theme", value), theme);
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/dashboard");
      await expect(page.locator(".skeleton-page, [aria-busy='true']")).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${theme} ${size.name}: desplazamiento lateral`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/shell/${theme}-${size.name}.png` });
      if (size.width < 768) {
        const small = await page.evaluate(() =>
          [
            ...document.querySelectorAll<HTMLElement>(
              ".bottom-nav a, .bottom-nav button, .home-tab, .topbar a, .topbar button",
            ),
          ]
            .filter((el) => el.offsetParent !== null)
            .map((el) => ({
              el: el.textContent?.trim() || el.getAttribute("aria-label"),
              box: el.getBoundingClientRect(),
            }))
            .filter(({ box }) => box.height < 43.5 || box.width < 43.5)
            .map(({ el, box }) => `${el} ${Math.round(box.width)}x${Math.round(box.height)}`),
        );
        expect(small, `${theme}: objetivos táctiles menores de 44 px`).toEqual([]);
      }
    }
  }

  // Teclado en escritorio: el primer Tab llega al enlace «Saltar al contenido» y todo foco muestra un contorno.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  for (let index = 0; index < 12; index++) {
    await page.keyboard.press("Tab");
    const style = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const css = getComputedStyle(el);
      return {
        tag: el.tagName,
        outline: css.outlineStyle !== "none" && parseFloat(css.outlineWidth) > 0,
        shadow: css.boxShadow !== "none",
        border: css.borderStyle,
      };
    });
    expect(style.outline || style.shadow, `Tab ${index + 1}: ${style.tag} sin indicador de foco`).toBe(true);
  }

  // Menú móvil: se abre con el teclado y Escape lo cierra devolviendo el foco.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const more = page.locator(".bottom-nav").getByRole("button", { name: "Más" });
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-navigation")).toHaveClass(/sidebar-open/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#main-navigation")).not.toHaveClass(/sidebar-open/);
});

test("módulos operativos: sin desplazamiento lateral en 390, 768 y 1440 px, en claro y oscuro", async ({ page }) => {
  test.setTimeout(240000);
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  const routes = [
    "/clientes",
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
  ];
  const problems: string[] = [];
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => localStorage.setItem("theme", value), theme);
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      for (const route of routes) {
        await page.goto(route);
        await expect(page.locator("[aria-busy='true'], .skeleton-page")).toHaveCount(0);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (overflow > 0) problems.push(`${theme} ${size.name} ${route}: +${overflow}px`);
      }
    }
  }
  expect(problems).toEqual([]);
});
