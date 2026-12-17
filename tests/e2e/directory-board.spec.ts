import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const suffix = randomUUID().slice(0, 8);
const day = (offset: number) => new Date(Date.now() - 6 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
test.afterAll(() => db.end());

test("clientes: tablero por estado, actividad, exportar y archivar la selección", async ({ page }) => {
  test.setTimeout(90000);
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const a = `brd-a-${suffix}`,
    b = `brd-b-${suffix}`,
    plan = `brd-plan-${suffix}`;
  const seed = (id: string, first: string) =>
    db.query(
      'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,whatsapp,"communicationConsent","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$6,true,now())',
      [id, gym, `MG-${id.toUpperCase()}`, first, `Tablero${suffix}`, "55990011"],
    );
  await seed(a, "Ana");
  await seed(b, "Beto");
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,150,now())',
    [plan, gym, `Plan ${plan}`],
  );
  await db.query(
    `INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$3,$1,$4,$5::date,$6::date,150,'PENDING',$7)`,
    [plan, gym, a, `Plan ${plan}`, day(0), day(29), randomUUID()],
  );
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
    await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    await page.goto(`/clientes?q=Tablero${suffix}`);

    await page.getByRole("button", { name: "Vista de tablero" }).click();
    const pending = page.getByRole("region", { name: "Pendiente de pago" });
    await expect(pending).toContainText("Ana");
    await expect(pending).toContainText("Q 150.00");
    await expect(pending.getByRole("link", { name: "Cobrar" })).toHaveAttribute(
      "href",
      `/pagos/nuevo?membership=${plan}`,
    );
    await expect(page.getByRole("region", { name: "Sin membresía" })).toContainText("Beto");
    await page.screenshot({ path: "test-results/pro-tablero.png", animations: "disabled" });

    await pending.getByRole("button", { name: `Ana Tablero${suffix}`, exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Resumen del cliente" });
    await expect(drawer.locator(".timeline")).toContainText(`Membresía Plan ${plan}`);
    await expect(drawer.locator(".timeline")).toContainText("Alta del socio");
    await page.screenshot({ path: "test-results/pro-actividad.png", animations: "disabled" });
    await drawer.getByRole("button", { name: "Cerrar panel" }).click();

    await page.getByRole("button", { name: "Vista de tabla" }).click();
    await page.getByRole("checkbox", { name: "Seleccionar todos los visibles" }).check();
    const bar = page.getByRole("toolbar", { name: "Acciones en lote" });
    await expect(bar).toContainText("2 seleccionados");
    await page.screenshot({ path: "test-results/pro-lote.png", animations: "disabled" });
    const csv = await page.request.get((await bar.getByRole("link", { name: "Exportar CSV" }).getAttribute("href"))!);
    const rows = (await csv.text()).trim().split("\r\n");
    expect(rows).toHaveLength(3);
    await bar.getByRole("button", { name: "Archivar" }).click();
    await page.getByRole("dialog", { name: "Confirmar archivado" }).getByRole("button", { name: "Archivar" }).click();
    await expect
      .poll(
        async () =>
          (await db.query('SELECT count(*)::int AS n FROM "Customer" WHERE id = ANY($1) AND "isActive"', [[a, b]]))
            .rows[0].n,
      )
      .toBe(0);
    expect(
      (
        await db.query(
          `SELECT count(*)::int AS n FROM "AuditLog" WHERE action='CUSTOMER_ARCHIVED' AND "entityId" = ANY($1)`,
          [[a, b]],
        )
      ).rows[0].n,
    ).toBe(2);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/clientes?status=archived&q=Tablero${suffix}`);
    await page.getByRole("checkbox", { name: `Elegir a Ana Tablero${suffix}` }).check();
    await expect(page.getByRole("toolbar", { name: "Acciones en lote" })).toContainText("1 seleccionado");
    await page.screenshot({ path: "test-results/pro-lote-movil.png", animations: "disabled" });
    await page.getByRole("button", { name: "Vista de tablero" }).click();
    await expect(page.getByRole("region", { name: "Tablero de socios por estado" })).toBeVisible();
    await page.screenshot({ path: "test-results/pro-tablero-movil.png", animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  } finally {
    await db.query('DELETE FROM "Membership" WHERE id=$1', [plan]);
    await db.query('DELETE FROM "MembershipPlan" WHERE id=$1', [plan]);
    await db.query('DELETE FROM "Customer" WHERE id = ANY($1)', [[a, b]]);
  }
});
