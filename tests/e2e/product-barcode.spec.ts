import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createSessionToken, SESSION_COOKIE } from "../../src/lib/auth/tokens";

test.skip(!process.env.TEST_DATABASE_URL, "Requiere el runner PostgreSQL aislado.");
test("product barcode USB scans beyond 500, exact lookup, admin labels and stock adjustments", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const url = new URL(process.env.TEST_DATABASE_URL!);
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toBe("/mastergym_test");
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const gymIds: string[] = [];
  const contexts = [];
  async function fixture(role: "ADMIN" | "STAFF", existingGym?: string) {
    const gymId = existingGym ?? randomUUID(),
      userId = randomUUID();
    if (!existingGym) {
      gymIds.push(gymId);
      await db.query('INSERT INTO "Gym" (id,slug,name,"updatedAt") VALUES ($1,$2,$3,now())', [
        gymId,
        gymId,
        "Barcode gym",
      ]);
    }
    await db.query(
      'INSERT INTO "User" (id,"gymId",email,name,role,"passwordHash","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
      [userId, gymId, `${userId}@example.test`, role, role, "disabled-test"],
    );
    // El efectivo exige turno abierto de quien cobra.
    await db.query('INSERT INTO "CashShift" (id,"gymId","actorId","requestKey",opening) VALUES ($1,$2,$3,$4,0)', [
      randomUUID(),
      gymId,
      userId,
      randomUUID(),
    ]);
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
    const admin = await fixture("ADMIN"),
      foreign = await fixture("ADMIN"),
      staff = await fixture("STAFF", admin.gymId);
    await db.query(
      "INSERT INTO \"Product\" (id,\"gymId\",sku,name,category,cost,price,stock) SELECT $1||i::text,$2,'BULK-'||i::text,'A bulk '||i::text,'Test',0.10,0.30,5 FROM generate_series(1,501) i",
      [randomUUID(), admin.gymId],
    );
    const target = randomUUID();
    await db.query(
      'INSERT INTO "Product" (id,"gymId",sku,barcode,name,category,cost,price,stock) VALUES ($1,$2,$3,$4,$5,$6,0.10,0.30,10)',
      [target, admin.gymId, "Exact-SKU", "000000123456", "ZZZ Scanner target", "Test"],
    );
    const anonymous = await browser.newContext({ baseURL });
    contexts.push(anonymous);
    expect((await anonymous.request.get("/api/products/lookup?code=Exact-SKU")).status()).toBe(401);
    await page.context().addCookies([staff.cookie]);
    await page.goto("/ventas");
    const scan = page.getByLabel("Escanear código de barras o SKU exacto");
    await expect(scan).toBeFocused();
    await expect(page.getByLabel("Cantidad ZZZ Scanner target")).toHaveCount(0);
    for (let i = 0; i < 3; i++) {
      await scan.fill("000000123456");
      await scan.press("Enter");
    }
    await expect(page.getByLabel("Cantidad ZZZ Scanner target")).toHaveValue("3");
    await expect(page.getByText("Total: Q 0.90", { exact: true })).toBeVisible();
    await expect(scan).toBeFocused();
    await scan.fill("Exact-SKU");
    await scan.press("Enter");
    await expect(page.getByLabel("Cantidad ZZZ Scanner target")).toHaveValue("4");
    await page.getByRole("heading", { name: "Vender" }).click();
    await expect(scan).not.toBeFocused();
    await page.keyboard.type("000000123456");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Cantidad ZZZ Scanner target")).toHaveValue("5");
    await scan.fill("exact-sku");
    await scan.press("Enter");
    await expect(page.locator('p[role="alert"]')).toContainText("SKU exacto");
    expect((await db.query('SELECT count(*)::int AS n FROM "Sale" WHERE "gymId"=$1', [admin.gymId])).rows[0].n).toBe(0);
    expect((await page.request.get("/api/products/lookup?code=Exact-SKU&purpose=stock")).status()).toBe(403);
    const foreignContext = await browser.newContext({ baseURL });
    contexts.push(foreignContext);
    await foreignContext.addCookies([foreign.cookie]);
    expect(
      (await foreignContext.request.get(`/api/products/lookup?code=Exact-SKU&gymId=${admin.gymId}`)).status(),
    ).toBe(404);
    const result = await page.request.get("/api/products/lookup?code=Exact-SKU");
    expect(result.headers()["cache-control"]).toBe("private, no-store");
    expect(await result.json()).not.toHaveProperty("cost");
    await page.context().addCookies([admin.cookie]);
    await page.goto("/inventario");
    await page.getByRole("button", { name: "Nuevo producto", exact: true }).click();
    const quick = page.locator(".quick-entry-form");
    await quick.getByLabel("Nombre del producto").fill("Barcode UI");
    await quick.getByLabel("Costo", { exact: true }).fill("0.10");
    await quick.getByLabel("Precio de venta", { exact: true }).fill("0.30");
    await quick.getByRole("button", { name: "Generar código", exact: true }).click();
    const generated = await quick.getByLabel("Código de barras (opcional)").inputValue();
    expect(generated).toMatch(/^MG[0-9A-F]{20}$/);
    await quick.getByRole("button", { name: "Agregar producto", exact: true }).click();
    await expect(page.getByText("Producto guardado")).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await db.query('SELECT count(*)::int AS n FROM "Product" WHERE "gymId"=$1 AND barcode=$2', [
              admin.gymId,
              generated,
            ])
          ).rows[0].n,
        { timeout: 20000 },
      )
      .toBe(1);
    await page.goto(`/inventario?q=${generated}`);
    const details = page.locator("details").filter({ hasText: "Barcode UI" });
    await details.locator("summary").click();
    const sku = await details.getByLabel("SKU", { exact: true }).inputValue();
    await details.getByLabel("Código de barras (opcional)").fill("00099887766");
    await details.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect
      .poll(
        async () =>
          (await db.query('SELECT barcode FROM "Product" WHERE "gymId"=$1 AND sku=$2', [admin.gymId, sku])).rows[0]
            .barcode,
      )
      .toBe("00099887766");
    await page.goto("/inventario?q=00099887766");
    await details.locator("summary").click();
    await expect(details.getByLabel("SKU", { exact: true })).toHaveValue(sku);
    await details.getByRole("link", { name: "Imprimir etiqueta" }).click();
    await expect(page.locator(".product-label")).toContainText("00099887766");
    await expect(page.locator(".product-label img")).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".sidebar")).toBeHidden();
    await page.locator(".product-label").screenshot({ path: "test-results/browser/product-barcode-label.png" });
    await page.emulateMedia({ media: "screen" });
    const labelUrl = page.url();
    const foreignPage = await foreignContext.newPage();
    expect((await foreignPage.goto(labelUrl))?.status()).toBe(404);
    await page.context().addCookies([staff.cookie]);
    await page.goto(labelUrl);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.context().addCookies([admin.cookie]);
    await page.goto("/inventario");
    await expect(scan).toBeFocused();
    for (let i = 0; i < 2; i++) {
      await scan.fill("000000123456");
      await scan.press("Enter");
    }
    await expect(page.getByLabel("Unidades a ajustar")).toHaveValue("2");
    expect((await db.query('SELECT stock FROM "Product" WHERE id=$1', [target])).rows[0].stock).toBe(10);
    await page.getByLabel("Motivo del ajuste").fill("Entrada aislada por lector USB");
    await page.getByRole("button", { name: "Registrar movimiento escaneado" }).click();
    await expect
      .poll(async () => (await db.query('SELECT stock FROM "Product" WHERE id=$1', [target])).rows[0].stock)
      .toBe(12);
    expect(
      (await db.query('SELECT count(*)::int AS n FROM "InventoryMovement" WHERE "productId"=$1', [target])).rows[0].n,
    ).toBe(1);
  } finally {
    for (const context of contexts) await context.close();
    for (const table of [
      "InventoryMovement",
      "SalePayment",
      "SaleItem",
      "Sale",
      "CashShift",
      "Product",
      "AuditLog",
      "Session",
      "User",
    ])
      await db.query(`DELETE FROM "${table}" WHERE "gymId"=ANY($1::text[])`, [gymIds]);
    await db.query('DELETE FROM "Gym" WHERE id=ANY($1::text[])', [gymIds]);
    await db.end();
  }
});
