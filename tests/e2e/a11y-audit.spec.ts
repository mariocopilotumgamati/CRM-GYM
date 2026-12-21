import { expect, test, type Page } from "@playwright/test";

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

/** Reglas WCAG verificables en el DOM: nombres accesibles, etiquetas, imágenes, encabezados y un único <main>. */
async function audit(page: Page) {
  return page.evaluate(() => {
    const visible = (el: Element) => {
      const box = (el as HTMLElement).getBoundingClientRect();
      const style = getComputedStyle(el);
      return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const name = (el: Element) => {
      const labelled = el
        .getAttribute("aria-labelledby")
        ?.split(" ")
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" ");
      return (
        el.getAttribute("aria-label") ||
        labelled ||
        el.textContent ||
        el.getAttribute("title") ||
        el.querySelector("img[alt]")?.getAttribute("alt") ||
        ""
      ).trim();
    };
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).split(" ")[0] : ""}`;
    const out: string[] = [];
    for (const el of document.querySelectorAll("button, a[href], [role='button'], [role='tab']"))
      if (visible(el) && !name(el)) out.push(`sin nombre accesible: ${describe(el)} ${el.outerHTML.slice(0, 160)}`);
    for (const el of document.querySelectorAll("input:not([type='hidden']), select, textarea")) {
      if (!visible(el)) continue;
      const input = el as HTMLInputElement;
      const labelled =
        input.labels?.length ||
        el.getAttribute("aria-label") ||
        el.getAttribute("aria-labelledby") ||
        el.getAttribute("title");
      if (!labelled) out.push(`campo sin etiqueta: ${describe(el)} name=${input.name}`);
    }
    for (const el of document.querySelectorAll("img:not([alt])"))
      out.push(`imagen sin alt: ${(el as HTMLImageElement).src.slice(-30)}`);
    if (document.querySelectorAll("main").length !== 1) out.push("debe haber exactamente un <main>");
    if (document.querySelectorAll("h1").length !== 1)
      out.push(`h1 por pantalla: ${document.querySelectorAll("h1").length}`);
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    for (const id of new Set(ids.filter((value, index) => ids.indexOf(value) !== index)))
      out.push(`id duplicado: ${id}`);
    for (const el of document.querySelectorAll("[role='tablist']"))
      if (!el.getAttribute("aria-label")) out.push("tablist sin aria-label");
    for (const el of document.querySelectorAll("[onclick]")) out.push(`div/elemento con onclick: ${describe(el)}`);
    return out;
  });
}

test("accesibilidad: nombres, etiquetas, imágenes y estructura en todas las pantallas del panel", async ({ page }) => {
  test.setTimeout(240000);
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  const problems: string[] = [];
  for (const size of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator("[aria-busy='true'], .skeleton-page")).toHaveCount(0);
      problems.push(...(await audit(page)).map((item) => `${size.width}px ${route}: ${item}`));
    }
  }
  expect([...new Set(problems)]).toEqual([]);
});
