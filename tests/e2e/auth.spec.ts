import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Pool } from "pg";

test.skip(!process.env.TEST_DATABASE_URL || !process.env.SEED_ADMIN_PASSWORD, "Ejecuta npm run test:integration para crear un entorno aislado.");
let db: Pool;
let otherGymId: string;

async function login(page: Page, role: "ADMIN" | "STAFF") {
  await page.goto("/login");
  await page.getByLabel("Identificador del gimnasio").fill("master-gym");
  await page.getByLabel("Correo electrónico").fill(process.env[role === "ADMIN" ? "SEED_ADMIN_EMAIL" : "SEED_STAFF_EMAIL"]!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env[role === "ADMIN" ? "SEED_ADMIN_PASSWORD" : "SEED_STAFF_PASSWORD"]!);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Vista general." })).toBeVisible();
}

test.beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL!;
  if (!/test/i.test(new URL(url).pathname)) throw new Error("E2E requiere una base de pruebas aislada.");
  db = new Pool({ connectionString: url });
  otherGymId = `browser-${randomBytes(8).toString("hex")}`;
  await db.query('INSERT INTO "Gym" (id, slug, name, "updatedAt") VALUES ($1, $2, $3, now())', [otherGymId, otherGymId, "Otro gimnasio privado"]);
  await db.query('INSERT INTO "User" (id, "gymId", email, name, role, "passwordHash", "updatedAt") SELECT $1, $2, $3, $4, \'ADMIN\', "passwordHash", now() FROM "User" WHERE email = $5 LIMIT 1', [otherGymId, otherGymId, "externo@example.test", "Usuario externo privado", process.env.SEED_ADMIN_EMAIL]);
});

test.afterAll(async () => {
  if (!db) return;
  await db.query('DELETE FROM "Customer" WHERE "gymId" = $1', [otherGymId]);
  await db.query('DELETE FROM "User" WHERE "gymId" = $1', [otherGymId]);
  await db.query('DELETE FROM "Gym" WHERE id = $1', [otherGymId]);
  await db.end();
});

test("public access redirects to login and returns protected API status", async ({ page, request }) => {
  const response = await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  expect(response?.headers()["x-frame-options"]).toBe("DENY");
  expect((await request.get("/api/admin/users")).status()).toBe(401);
  expect((await request.get("/api/health")).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/login-desktop.png"), fullPage: true, animations: "disabled" });
});

test("ADMIN session is secure, displays real records and rejects tenant manipulation", async ({ page, context }) => {
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  await login(page, "ADMIN");
  const cookie = (await context.cookies()).find((entry) => entry.name === "mastergym_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  expect(cookie?.secure).toBe(false); // Explicitly local HTTP; HTTPS uses Secure.
  expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000);
  const usersResponse = await page.request.get(`/api/admin/users?gymId=${otherGymId}`);
  expect(usersResponse.status()).toBe(200);
  const payload = await usersResponse.json();
  expect(payload.users).toHaveLength(2);
  expect(JSON.stringify(payload)).not.toContain("externo@example.test");
  expect(JSON.stringify(payload)).not.toContain("passwordHash");
  expect(JSON.stringify(payload)).not.toContain("tokenHash");
  await expect(page.getByText("Usuarios del equipo", { exact: true })).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/dashboard-desktop.png"), fullPage: true, animations: "disabled" });
  await page.getByRole("link", { name: "Configuración", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Configuración." })).toBeVisible();
  await expect(page.getByText(process.env.SEED_STAFF_EMAIL!, { exact: true })).toBeVisible();
  await expect(page.getByText("Usuario externo privado")).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/\/configuracion$/);
  expect(runtimeErrors).toEqual([]);
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/admin/users")).status()).toBe(401);
  const persisted = await db.query('SELECT count(*) FROM "Session" WHERE "tokenHash" = $1', [createHash("sha256").update(cookie!.value).digest("hex")]);
  expect(persisted.rows[0].count).toBe("0");
});

test("STAFF cannot open ADMIN routes and mobile navigation remains usable", async ({ page }) => {
  await login(page, "STAFF");
  await expect(page.getByRole("link", { name: "Configuración", exact: true })).toHaveCount(0);
  await expect(page.getByText("Usuarios del equipo", { exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/admin/users")).status()).toBe(403);
  await page.goto("/configuracion");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Solo se muestra la actividad de tu cuenta.")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Abrir menú" })).toBeVisible();
  await expect(page.locator("#main-navigation")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: path.resolve("test-results/dashboard-mobile.png"), fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await expect(page.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Navegación principal" })).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  expect(await page.locator("#main-navigation").evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Abrir menú" })).toHaveAttribute("aria-expanded", "false");
});

test("expired and forged cookies cannot authorize a request", async ({ page, context }) => {
  await login(page, "ADMIN");
  const cookie = (await context.cookies()).find((entry) => entry.name === "mastergym_session")!;
  await db.query('UPDATE "Session" SET "expiresAt" = now() - interval \'1 minute\' WHERE "tokenHash" = $1', [createHash("sha256").update(cookie.value).digest("hex")]);
  expect((await page.request.get("/api/admin/users")).status()).toBe(401);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await context.addCookies([{ name: "mastergym_session", value: randomBytes(32).toString("base64url"), url: process.env.E2E_BASE_URL! }]);
  expect((await page.request.get("/api/admin/users")).status()).toBe(401);
});

test("cross-origin login POST cannot create a persisted session", async ({ page }) => {
  const before = await db.query('SELECT count(*) FROM "Session"');
  await page.goto("/login");
  await page.route("**/login", async (route) => {
    if (route.request().method() === "POST") {
      await route.continue({ headers: { ...route.request().headers(), origin: "https://foreign.invalid" } });
    } else await route.continue();
  });
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  const submission = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await submission;
  const after = await db.query('SELECT count(*) FROM "Session"');
  expect(after.rows[0].count).toBe(before.rows[0].count);
  expect(page.url()).not.toContain("/dashboard");
});

test("ADMIN creates a plan; STAFF registers, edits and requests a pending membership",async({page})=>{
 await login(page,"ADMIN");
 await page.goto("/planes");
 await page.getByLabel("Nombre del plan").fill("Mensual prueba");
 await page.getByLabel("Precio en quetzales (ej. 150.00)").fill("150.25");
 await page.getByRole("button",{name:"Guardar",exact:true}).click();
 await expect(page.locator("summary")).toContainText("Mensual prueba");
 await page.getByRole("button",{name:"Cerrar sesión",exact:true}).click();
 await login(page,"STAFF");
 await page.goto("/planes");await expect(page).toHaveURL(/\/dashboard$/);
 await page.goto("/clientes/nuevo");
 await page.getByLabel("Primer nombre",{exact:true}).fill("Cliente prueba");
 await page.getByLabel("Primer apellido",{exact:true}).fill("Recepcion");
 await page.getByLabel("Teléfono",{exact:true}).fill("55554321");
 await page.getByRole("button",{name:"Guardar",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Cliente prueba Recepcion"})).toBeVisible();
 await page.getByLabel("Observaciones").fill("Datos actualizados");
 await page.getByRole("button",{name:"Guardar",exact:true}).click();
 await page.reload();await expect(page.getByLabel("Observaciones")).toHaveValue("Datos actualizados");
 await page.getByRole("button",{name:"Crear solicitud"}).click();
 await expect(page.getByRole("cell",{name:"Pendiente de pago",exact:true})).toBeVisible();
 await expect(page.getByRole("cell",{name:"Q 150.25",exact:true})).toBeVisible();
 await page.evaluate(()=>{(document.activeElement as HTMLElement | null)?.blur();window.scrollTo(0,0);});
 await page.screenshot({path:path.resolve("test-results/customer-profile.png"),fullPage:true,animations:"disabled"});
});

test("QR download, printing, camera decoding, USB input, revocation and ADMIN exception", async ({ page }) => {
  const id = `access-${randomBytes(6).toString("hex")}`;
  const token = randomBytes(32).toString("base64url");
  const code = `MG-${id.toUpperCase()}`;
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query('INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())', [id, gym, code, "Acceso", "Fixture", "55558888", token]);
  await db.query('INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())', [id + "foreign", otherGymId, "FOREIGN", "Privado", "Fixture", "55558888", randomBytes(32).toString("base64url")]);
  await db.query('INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,1,10,now())', [id, gym, "Access fixture"]);
  // Paid ACTIVE membership is a test fixture, never created in the operational database.
  await db.query('INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$1,$1,$3,(now() AT TIME ZONE \'America/Guatemala\')::date,(now() AT TIME ZONE \'America/Guatemala\')::date,10,\'ACTIVE\',$4)', [id, gym, "Access fixture", crypto.randomUUID()]);
  expect((await page.request.get(`/api/customers/${id}/qr`)).status()).toBe(401);
  await login(page, "STAFF");
  const qr = await page.request.get(`/api/customers/${id}/qr?download=1`);
  expect(qr.status()).toBe(200);
  expect(qr.headers()["content-type"]).toBe("image/png");
  expect(qr.headers()["cache-control"]).toContain("no-store");
  expect(qr.headers()["content-disposition"]).toContain("attachment");
  expect((await qr.body()).subarray(1, 4).toString()).toBe("PNG");
  expect((await page.request.get(`/api/customers/${id}foreign/qr`)).status()).toBe(404);
  await page.goto(`/clientes/${id}`);
  await expect(page.getByRole("button", { name: "Revocar QR" })).toHaveCount(0);
  await page.getByRole("link", { name: "Imprimir credencial" }).click();
  await page.locator("img[alt='Credencial QR']").evaluate(async image => { await (image as HTMLImageElement).decode(); });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.screenshot({ path: path.resolve("test-results/qr-print.png"), fullPage: true, animations: "disabled" });
  await page.emulateMedia({ media: "screen" });
  await page.goto("/acceso");
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Denied", "NotAllowedError"); }; });
  await page.getByRole("button", { name: "Abrir cámara" }).click();
  await expect(page.getByText(/No se pudo abrir la cámara/)).toBeVisible();
  // Optical pipeline uses a real PNG through a synthetic video track, not a mocked decoder.
  await page.evaluate(customerId => {
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image(); image.src = `/api/customers/${customerId}/qr`; await image.decode();
      const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 480;
      const ctx = canvas.getContext("2d")!; ctx.fillStyle = "white"; ctx.fillRect(0, 0, 640, 480); ctx.drawImage(image, 80, 0, 480, 480);
      return canvas.captureStream(10);
    };
  }, id);
  await page.getByRole("button", { name: "Abrir cámara" }).click();
  await expect(page.getByRole("heading", { name: "Ingreso registrado", exact: true })).toBeVisible();
  expect(await page.locator("video").evaluate(video => (video as HTMLVideoElement).srcObject === null)).toBe(true);
  // A USB reader behaves as keyboard text followed by Enter.
  await page.getByLabel("Contenido del QR").fill(`MG1:${token}`);
  await page.getByLabel("Contenido del QR").press("Enter");
  await expect(page.getByRole("heading", { name: "Visita ya registrada" })).toBeVisible();
  expect((await db.query('SELECT count(*) FROM "Attendance" WHERE "customerId"=$1', [id])).rows[0].count).toBe("1");
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "ADMIN");
  await page.goto(`/clientes/${id}`);
  await page.getByText("Rotar o revocar código", { exact: true }).click();
  await page.getByRole("button", { name: "Revocar QR", exact: true }).click();
  await expect(page.getByText("Sin QR vigente.")).toBeVisible();
  expect((await page.request.get(`/api/customers/${id}/qr`)).status()).toBe(404);
  await page.goto("/acceso");
  await page.getByLabel("Contenido del QR").fill(`MG1:${token}`);
  await page.getByLabel("Contenido del QR").press("Enter");
  await expect(page.getByText(/Código inválido, revocado/)).toBeVisible();
  await db.query('UPDATE "Membership" SET "startDate"="startDate"-1,"endDate"="endDate"-1 WHERE id=$1', [id]);
  await db.query('UPDATE "Attendance" SET "createdAt"=now()-interval \'2 minutes\' WHERE "customerId"=$1', [id]);
  await page.getByLabel("Modo de lectura").selectOption("MANUAL");
  await page.getByLabel("Código de cliente", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Verificar y registrar" }).click();
  await expect(page.getByRole("heading", { name: "Acceso no autorizado" })).toBeVisible();
  await page.getByLabel("Motivo de excepción").fill("Visita de cortesía autorizada");
  await page.getByRole("button", { name: "Autorizar excepción y registrar" }).click();
  await expect(page.getByRole("heading", { name: "Ingreso registrado", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#main-navigation")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: path.resolve("test-results/access-mobile.png"), fullPage: true, animations: "disabled" });
  await db.query('DELETE FROM "Customer" WHERE id=$1', [id + "foreign"]);
});

test("cash receipt and private transfer approval work through the browser",async({page})=>{
 const id=`pay-${randomBytes(6).toString("hex")}`;
 const gym=(await db.query('SELECT id FROM "Gym" WHERE slug=$1',["master-gym"])).rows[0].id;
 await db.query('INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"updatedAt") VALUES ($1::text,$2,$1::text,\'Cobro\',\'Fixture\',\'55550077\',now())',[id,gym]);
 await db.query('INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1::text,$2,$1::text,1,125.25,now())',[id,gym]);
 for(const offset of [0,1])await db.query('INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$3,$3,\'Cobro prueba\',(now() AT TIME ZONE \'America/Guatemala\')::date+$4::int,(now() AT TIME ZONE \'America/Guatemala\')::date+$4::int,125.25,\'PENDING\',$5)',[id+offset,gym,id,offset,crypto.randomUUID()]);
 await login(page,"STAFF");await page.goto(`/pagos/nuevo?membership=${id}0`);
 await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Registrar pago"}).click();
 await expect(page.getByRole("heading",{name:"Recibo interno"})).toBeVisible();
 const cashId=page.url().split("/").pop()!;
 const receipt=await page.request.get(`/api/payments/${cashId}/receipt`);expect(receipt.status()).toBe(200);expect(await receipt.text()).toContain("GTQ 125.25");
 await page.emulateMedia({media:"print"});await page.screenshot({path:path.resolve("test-results/receipt-print.png"),fullPage:true,animations:"disabled"});await page.emulateMedia({media:"screen"});
 await page.goto(`/pagos/nuevo?membership=${id}1`);await page.getByLabel("Método",{exact:true}).selectOption("TRANSFER");
 await page.getByLabel("Referencia bancaria").fill("BANK-E2E");
 await page.getByLabel(/Comprobante \(PNG/).setInputFiles({name:"test.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=","base64")});
 await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Registrar pago"}).click();
 await expect(page.getByText("Pendiente de aprobación",{exact:true})).toBeVisible();
 const transferId=page.url().split("/").pop()!;
 expect((await page.request.get(`/api/payments/${transferId}/receipt`)).status()).toBe(404);
 expect((await page.request.get(`/api/payments/${transferId}/evidence`)).status()).toBe(200);
 await expect(page.getByRole("button",{name:"Guardar decisión"})).toHaveCount(0);
 await page.getByRole("button",{name:"Cerrar sesión",exact:true}).click();
 await expect(page).toHaveURL(/\/login/);
 expect((await page.request.get(`/api/payments/${transferId}/evidence`)).status()).toBe(401);
 await login(page,"ADMIN");await page.goto("/notificaciones");await page.getByRole("link",{name:/BANK-E2E/}).click();
 await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Guardar decisión"}).click();
 await expect(page.getByRole("heading",{name:"Recibo interno"})).toBeVisible();
 expect((await db.query('SELECT status FROM "Membership" WHERE id=$1',[id+1])).rows[0].status).toBe("ACTIVE");
 await page.screenshot({path:path.resolve("test-results/payment-confirmed.png"),fullPage:true,animations:"disabled"});
});

test("inventory product entry and cash sale persist through the browser", async ({page}) => {
 test.setTimeout(60000);
 const name=`Bebida ${randomBytes(4).toString("hex")}`;
 await login(page,"ADMIN"); await page.goto("/inventario");
 await page.getByText("Nuevo producto",{exact:true}).click();
 const form=page.locator('form').filter({has:page.locator('input[name="sku"]')}).first();
 await form.getByLabel("SKU",{exact:true}).fill(name);
 await form.getByLabel("Nombre",{exact:true}).fill(name);
 await form.getByLabel("Categoría",{exact:true}).fill("Bebidas");
 await form.getByLabel("Costo Q",{exact:true}).fill("2.10");
 await form.getByLabel("Precio Q",{exact:true}).fill("5.25");
 await form.getByRole("button",{name:"Guardar",exact:true}).click();
 const product=page.locator("details").filter({has:page.locator("summary",{hasText:name})});
 await expect(product).toBeVisible(); await product.locator("summary").click();
 await product.getByLabel("Cantidad (+ entrada / − salida)").fill("10");
 await product.getByLabel("Motivo (mínimo 10 caracteres)").fill("Compra inicial verificada");
 await product.getByRole("button",{name:"Registrar movimiento"}).click();
 await expect(product.locator("summary")).toContainText("Stock: 10");
 await page.getByRole("button",{name:"Cerrar sesión",exact:true}).click();await expect(page).toHaveURL(/\/login/);
 await login(page,"STAFF");await page.goto("/ventas");
 await page.getByLabel(`Cantidad ${name}`,{exact:true}).fill("2");
 await expect(page.getByText("Total: Q 10.50",{exact:true})).toBeVisible();
 await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Confirmar venta"}).click();
 await expect(page.getByRole("heading",{name:"Recibo de venta"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Total Q 10.50"})).toBeVisible();
 const saved=await db.query('SELECT stock FROM "Product" WHERE name=$1',[name]);expect(saved.rows[0].stock).toBe(8);
 await page.reload();expect((await db.query('SELECT stock FROM "Product" WHERE name=$1',[name])).rows[0].stock).toBe(8);
 await page.screenshot({path:path.resolve("test-results/sale-receipt.png"),fullPage:true});
 await page.goto("/inventario");await expect(page).not.toHaveURL(/\/inventario$/);
});

test("cash opening closing and protected commercial export",async({page})=>{
 await login(page,"STAFF");await page.goto("/caja");
 await page.getByLabel("Fondo inicial Q",{exact:true}).fill("100.25");
 await page.getByRole("button",{name:"Abrir turno",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Mi turno abierto"})).toBeVisible();
 await page.getByLabel("Efectivo contado Q",{exact:true}).fill("99.25");
 await page.getByRole("button",{name:"Cerrar turno",exact:true}).click();
 await expect(page.getByRole("alert").filter({hasText:"Explica la diferencia"})).toBeVisible();
 await page.getByLabel("Efectivo contado Q",{exact:true}).fill("99.25");
 await page.getByLabel("Observación (obligatoria si hay diferencia)").fill("Diferencia verificada de un quetzal");
 await page.getByRole("button",{name:"Cerrar turno",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Abrir mi turno"})).toBeVisible();
 expect((await page.request.get("/api/reports")).status()).toBe(403);
 await page.getByRole("button",{name:"Cerrar sesión",exact:true}).click();await expect(page).toHaveURL(/\/login/);
 await login(page,"ADMIN");await page.goto("/reportes");
 await expect(page.getByRole("heading",{name:"Reportes comerciales"})).toBeVisible();
 const exportFile=await page.request.get("/api/reports");expect(exportFile.status()).toBe(200);expect(await exportFile.text()).toContain("Importe GTQ");
 expect((await page.request.get("/api/reports?from=invalid")).status()).toBe(400);
 await page.screenshot({path:path.resolve("test-results/reports.png"),fullPage:true});
});

test("ADMIN manages employees and STAFF cannot access the page",async({page})=>{
 test.setTimeout(60000);
 const email=`employee-${randomBytes(5).toString("hex")}@example.test`;
 const initial=randomBytes(24).toString("hex"),replacement=randomBytes(24).toString("hex");
 await login(page,"ADMIN");await page.goto("/empleados");
 await page.getByText("Nuevo empleado",{exact:true}).click();
 const create=page.locator("form").filter({has:page.locator('input[name="mode"][value="create"]')});
 await create.getByLabel("Nombre",{exact:true}).fill("Empleado de prueba");await create.getByLabel("Correo electrónico",{exact:true}).fill(email);
 await create.getByLabel("Nueva contraseña (12–128 caracteres)").fill(initial);
 await create.getByRole("button",{name:"Crear empleado"}).click();
 const detail=page.locator("details").filter({has:page.locator("summary",{hasText:email})});await expect(detail).toBeVisible();await detail.locator("summary").click();
 const reset=detail.locator("form").filter({has:page.locator('input[name="mode"][value="password"]')});
 await reset.getByLabel("Nueva contraseña (12–128 caracteres)").fill(replacement);await reset.getByRole("button",{name:"Restablecer contraseña"}).click();
 await expect(page).toHaveURL(/\/empleados$/);await expect(detail).toBeVisible();
 // Esperar a la acción antes de volver a abrir el panel de edición.
 await expect(reset.locator('button[type="submit"]')).toBeEnabled();
 if(!await detail.locator("summary").evaluate(e=>(e.parentElement as HTMLDetailsElement).open))await detail.locator("summary").click();
 const edit=detail.locator("form").filter({has:page.locator('input[name="mode"][value="edit"]')});
 await edit.getByLabel("Cuenta activa",{exact:true}).uncheck();await edit.getByRole("button",{name:"Guardar empleado"}).click();
 await expect(detail.locator("summary")).toContainText("Inactivo");
 expect((await db.query('SELECT "isActive" FROM "User" WHERE email=$1',[email])).rows[0].isActive).toBe(false);
 await page.screenshot({path:path.resolve("test-results/employees.png"),fullPage:true});
 await page.getByRole("button",{name:"Cerrar sesión",exact:true}).click();await expect(page).toHaveURL(/\/login/);
 await login(page,"STAFF");await page.goto("/empleados");await expect(page).toHaveURL(/\/dashboard/);
});

test("WhatsApp prepares a draft without sending and records a manual declaration",async({page})=>{
 const id=`wa-${randomBytes(5).toString("hex")}`;
 await db.query('INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,whatsapp,"communicationConsent","updatedAt") SELECT $1::text,id,$1::text,\'Mensaje\',\'Prueba\',\'55551234\',\'55551234\',true,now() FROM "Gym" WHERE slug=\'master-gym\'',[id]);
 await login(page,"STAFF");await page.goto(`/clientes/${id}`);
 await page.getByLabel("Mensaje para revisar").fill("Hola, este texto es un borrador.");await page.getByRole("button",{name:"Preparar mensaje",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Mensaje preparado"})).toBeVisible();
 await expect(page.getByText("Pendiente de envío manual",{exact:true})).toBeVisible();
 const messageId=page.url().split("/").pop()!;
 const response=await page.request.get(`/api/messages/${messageId}/open`,{maxRedirects:0});expect(response.status()).toBe(302);expect(response.headers().location).toContain("https://wa.me/50255551234?text=");
 expect((await db.query('SELECT status FROM "AssistedMessage" WHERE id=$1',[messageId])).rows[0].status).toBe("PREPARED");
 await page.getByRole("checkbox").check();await page.getByRole("button",{name:"Registrar resultado"}).click();
 await expect(page.getByText("Envío declarado por empleado, no verificado por WhatsApp",{exact:true})).toBeVisible();
 await page.screenshot({path:path.resolve("test-results/assisted-message.png"),fullPage:true});
});
