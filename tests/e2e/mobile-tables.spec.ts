import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

test.skip(!process.env.TEST_DATABASE_URL, "Se ejecuta con test:integration -- --simple-ui.");
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const id = `aud-${randomUUID().slice(0, 8)}`;
test.afterAll(async () => {
  await db.query('DELETE FROM "Attendance" WHERE "customerId"=$1', [id]);
  await db.query('DELETE FROM "Customer" WHERE id=$1', [id]);
  await db.end();
});
test("teléfono: ninguna tabla se desborda ni se corta, en claro y oscuro", async ({ page }) => {
  test.setTimeout(240000);
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const admin = (await db.query('SELECT id FROM "User" WHERE "gymId"=$1 AND role=\'ADMIN\' LIMIT 1', [gym])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
    [id, gym, `MG-${id.slice(-6).toUpperCase()}`, "Auditoria", "Apellido Largo", "55550000"],
  );
  for (let i = 0; i < 4; i++)
    await db.query(
      'INSERT INTO "Attendance" (id,"gymId","customerId","actorId","requestKey",source,"createdAt","isException",reason) VALUES ($1,$2,$3,$4,$5,\'MANUAL\',now()-($6||\' hours\')::interval,true,\'Auditoria visual de tablas\')',
      [`${id}-${i}`, gym, id, admin, randomUUID(), String(i)],
    );
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  const routes = [
    "/dashboard",
    "/acceso",
    "/clientes",
    "/membresias",
    "/pagos",
    "/ventas",
    "/reportes",
    "/caja",
    "/configuracion",
    "/inventario",
    "/gastos",
  ];
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => localStorage.setItem("theme", t), theme);
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const info = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth - window.innerWidth,
        tables: [...document.querySelectorAll<HTMLElement>(".table-scroll")].map((el) => ({
          label: el.getAttribute("aria-label"),
          over: el.scrollWidth - el.clientWidth,
          stack: !!el.querySelector(".stack-table"),
          hidden: el.offsetParent === null,
        })),
      }));
      expect(info.page, `${theme} ${route}: la página no debe desplazarse de lado`).toBeLessThanOrEqual(0);
      for (const table of info.tables.filter((t) => !t.hidden))
        expect(table.over, `${theme} ${route}: tabla «${table.label}» cortada`).toBeLessThanOrEqual(0);
    }
  }
});
