import { expect, test } from "@playwright/test";

test("acceso: sin identificador visible, error claro, Enter, recuperación y ambos temas", async ({ page }) => {
  await page.setViewportSize({ width: 1344, height: 756 });
  await page.goto("/login");
  await expect(page.getByLabel("Identificador del gimnasio")).toHaveCount(0);
  await expect(page.locator('.signin-form input[name="gymSlug"]')).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();
  await expect(page.locator(".signin-headline")).toBeVisible();
  await page.screenshot({ path: "test-results/signin-claro.png", animations: "disabled" });
  await page.getByRole("button", { name: "Cambiar tema claro u oscuro" }).click();
  await page.screenshot({ path: "test-results/signin-oscuro.png", animations: "disabled" });

  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill("clave-incorrecta-123");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.locator(".signin-form [role=alert]")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".signin-headline")).toBeHidden();
  await page.screenshot({ path: "test-results/signin-movil.png", animations: "disabled" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await expect(page.getByRole("link", { name: "Recuperar acceso con código" })).toHaveAttribute("href", "/recuperar");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByLabel("Contraseña", { exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
});

test("cabeceras: CSP con nonce distinto por solicitud y scripts sin nonce bloqueados", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  const first = await page.goto("/login");
  const policy = first!.headers()["content-security-policy"] ?? "";
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  expect(nonce, "la respuesta trae CSP con nonce").toBeTruthy();
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).not.toContain("'unsafe-eval'");
  // http local: sin HSTS ni upgrade-insecure-requests.
  expect(first!.headers()["strict-transport-security"]).toBeUndefined();
  expect(policy).not.toContain("upgrade-insecure-requests");
  const second = await page.goto("/login");
  expect(/'nonce-([^']+)'/.exec(second!.headers()["content-security-policy"] ?? "")?.[1]).not.toBe(nonce);
  await expect(page.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();
  expect(violations, "la página propia no produce violaciones").toEqual([]);
  // Un manejador inyectado (XSS típico) no se ejecuta: la CSP bloquea código en línea sin nonce.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<img src="/__csp-check.png" onerror="window.__injected = true">');
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
});

test("rostro o huella: es la primera opción en un dispositivo activado y se invita a activarlo en Inicio", async ({
  page,
}) => {
  await page.goto("/login");
  const button = page.getByRole("button", { name: "Entrar con rostro o huella" });
  const submit = page.getByRole("button", { name: "Iniciar sesión" });
  await expect(button).toBeVisible();
  // Sin activar: el formulario va primero.
  expect((await button.boundingBox())!.y).toBeGreaterThan((await submit.boundingBox())!.y);

  await page.evaluate(() => localStorage.setItem("mg-passkey-device", "1"));
  await page.reload();
  expect((await button.boundingBox())!.y).toBeLessThan((await page.getByLabel("Correo electrónico").boundingBox())!.y);
  await expect(page.getByText("o entra con tu correo")).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByLabel("Contraseña", { exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  const nudge = page.getByRole("complementary", { name: "Entrar más rápido" });
  await expect(nudge).toBeVisible();
  await nudge.getByRole("button", { name: "Activar", exact: true }).click();
  await expect(nudge.getByLabel("Confirma tu contraseña")).toBeVisible();
  await nudge.getByRole("button", { name: "Ahora no" }).click();
  await expect(nudge).toBeHidden();
  await page.reload();
  await expect(nudge).toBeHidden();
});
