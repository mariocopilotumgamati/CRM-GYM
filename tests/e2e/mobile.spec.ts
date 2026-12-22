import { expect, test, type Page } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { Pool } from "pg";

test.skip(
  process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL,
  "Se ejecuta con test:integration -- --simple-ui.",
);
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const id = `mob-${randomUUID().slice(0, 8)}`;
test.beforeAll(async () => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [
      id,
      gym,
      `MG-${id.slice(-6).toUpperCase()}`,
      "Movil",
      "Prueba",
      `5${Math.floor(Math.random() * 1e7)}`.padEnd(8, "0"),
      randomBytes(32).toString("base64url"),
    ],
  );
  await db.query(
    `INSERT INTO "Product" (id,"gymId",sku,name,category,cost,price,stock,"minimumStock") VALUES ($1::text,$2,$1::text,'Agua móvil','Bebidas',3,8,20,2) ON CONFLICT DO NOTHING`,
    [id, gym],
  );
});
test.afterAll(async () => {
  await db.query('DELETE FROM "Product" WHERE id=$1', [id]);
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

for (const role of ["ADMIN", "STAFF"] as const) {
  test(`${role}: móvil sin desbordes, con barra inferior y botones táctiles`, async ({ page }) => {
    test.setTimeout(180000);
    await login(page, role);
    const routes =
      role === "ADMIN"
        ? [
            "/dashboard",
            "/clientes",
            `/clientes/${id}`,
            "/clientes/nuevo",
            "/cobranza",
            "/pagos",
            "/inventario",
            "/ventas",
            "/caja",
            "/gastos",
            "/reportes",
            "/empleados",
            "/planes",
            "/configuracion",
            "/membresias",
            "/mensajes",
            "/cuenta",
          ]
        : [
            "/dashboard",
            "/acceso",
            "/ventas",
            "/clientes",
            `/clientes/nuevo?customer=${id}`,
            "/cobranza",
            "/caja",
            "/cuenta",
          ];
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator(".skeleton-page, .ui-skeleton-stack"), route).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${route} desborda ${overflow}px`).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: path.resolve(
          `test-results/mobile-${role}${route.split("?")[0].replace(id, "detalle").replaceAll("/", "-")}.png`,
        ),
        fullPage: false,
        animations: "disabled",
      });
    }
    const bar = page.getByRole("navigation", { name: "Navegación rápida" });
    await expect(bar).toBeVisible();
    for (const link of await bar.getByRole("link").all())
      expect((await link.boundingBox())!.height, "alto táctil").toBeGreaterThanOrEqual(44);
    await bar.getByRole("button", { name: "Más" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
}

test("acceso en teléfono: la cámara es el modo principal y el lector queda en una sección aparte", async ({ page }) => {
  await login(page, "STAFF");
  await page.goto("/acceso");
  await expect(page.getByRole("button", { name: "Escanear QR con la cámara" })).toBeVisible();
  await expect(page.getByText("Usar tarjeta, código escrito o búsqueda")).toBeVisible();
  await expect(page.getByLabel("Contenido del QR")).toBeHidden();
  await expect(page.getByRole("button", { name: "Abrir cámara", exact: true })).toHaveCount(0);
  await page.getByText("Usar tarjeta, código escrito o búsqueda").click();
  await expect(page.getByLabel("Contenido del QR")).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/mobile-acceso-camara.png") });
});

test("acceso en teléfono: el botón de cámara lee un QR real y registra la visita", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const plan = `plan-${id}`;
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,100,now()) ON CONFLICT DO NOTHING',
    [plan, gym, `Plan ${id}`],
  );
  const today = new Date(Date.now() - 6 * 3600000),
    iso = (offset: number) => new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10);
  await db.query(
    `INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$3,$1,$4,$5::date,$6::date,100,'ACTIVE',$7)`,
    [plan, gym, id, `Plan ${id}`, iso(-1), iso(20), randomUUID()],
  );
  try {
    await login(page, "STAFF");
    await page.goto("/acceso");
    // La imagen del QR es real y pasa por un track de vídeo sintético; el decodificador no se simula.
    await page.evaluate(async (customerId) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const image = new Image();
        image.src = `/api/customers/${customerId}/qr`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 640, 480);
        ctx.drawImage(image, 80, 0, 480, 480);
        return canvas.captureStream(10);
      };
    }, id);
    await page.getByRole("button", { name: "Escanear QR con la cámara" }).click();
    await expect(page.getByRole("heading", { name: "Ingreso registrado", exact: true })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole("button", { name: "Escanear siguiente" })).toBeVisible();
  } finally {
    await db.query('DELETE FROM "Attendance" WHERE "customerId"=$1', [id]);
    await db.query('DELETE FROM "Membership" WHERE id=$1', [plan]);
    await db.query('DELETE FROM "MembershipPlan" WHERE id=$1', [plan]);
  }
});
