import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

test.skip(
  process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL,
  "Se ejecuta con test:integration -- --simple-ui.",
);
const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const id = `live-${randomUUID().slice(0, 8)}`;
const first = `Vivo${id.slice(-4).replace(/[^a-z0-9]/gi, "x")}`;
test.beforeAll(async () => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
    [id, gym, `MG-${id.slice(-6).toUpperCase()}`, first, "Busqueda", "55550000"],
  );
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,100,now())',
    [id, gym, `Plan ${id}`],
  );
  const today = new Date(Date.now() - 6 * 3600000),
    iso = (offset: number) => new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10);
  await db.query(
    `INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$1,$1,$3,$4::date,$5::date,100,'ACTIVE',$6)`,
    [id, gym, `Plan ${id}`, iso(-1), iso(9), randomUUID()],
  );
});
test.afterAll(async () => {
  await db.query('DELETE FROM "Attendance" WHERE "customerId"=$1', [id]);
  await db.query('DELETE FROM "Membership" WHERE id=$1', [id]);
  await db.query('DELETE FROM "MembershipPlan" WHERE id=$1', [id]);
  await db.query('DELETE FROM "Customer" WHERE id=$1', [id]);
  await db.end();
});

async function login(page: Page, role: "ADMIN" | "STAFF") {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env[`SEED_${role}_EMAIL`]!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env[`SEED_${role}_PASSWORD`]!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
}

test("entrada: la búsqueda en vivo muestra la vigencia y registra con un toque", async ({ page }) => {
  await login(page, "STAFF");
  await page.goto("/acceso");
  const counter = page.getByLabel("Ingresos de hoy");
  const before = Number((await counter.locator("b").innerText()).trim());
  const search = page.getByLabel("Buscar cliente (nombre, teléfono o código)");
  await search.fill("z");
  await expect(page.getByRole("list", { name: "Resultados de búsqueda" })).toHaveCount(0);
  await search.fill(`${first} Busq`);
  const row = page.getByRole("button", { name: new RegExp(`${first} Busqueda`) });
  await expect(row).toContainText(/Vigente · 10 días/);
  await search.press("Enter");
  await expect(page.getByRole("heading", { name: "Ingreso registrado", exact: true })).toBeVisible();
  await expect(search).toHaveValue("");
  await expect(counter.locator("b")).toHaveText(String(before + 1));
  await search.fill("zzz-nadie-existe");
  await expect(page.getByText("Sin clientes activos que coincidan.")).toBeVisible();
});

test("reportes: los filtros se aplican solos y muestran la comparación", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/reportes");
  await page.getByLabel("Método de pago").selectOption("CASH");
  await expect(page).toHaveURL(/method=CASH/);
  await expect(page.locator(".report-active-filters")).toContainText("Efectivo");
  await page.getByLabel("Método de pago").selectOption("");
  await expect(page).not.toHaveURL(/method=CASH/);
  await page.getByLabel("Buscar cobro, turno o empleado").fill("zzz-nada");
  await expect(page).toHaveURL(/q=zzz-nada/);
});
