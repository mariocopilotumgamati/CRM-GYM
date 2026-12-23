import sharp from "sharp";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { Pool } from "pg";

test.skip(
  !process.env.TEST_DATABASE_URL || !process.env.SEED_ADMIN_PASSWORD,
  "Ejecuta npm run test:integration para crear un entorno aislado.",
);
let db: Pool;
let otherGymId: string;

async function login(page: Page, role: "ADMIN" | "STAFF") {
  await page.goto("/login");
  await expect(page.getByLabel("Identificador del gimnasio")).toHaveCount(0);
  await page
    .getByLabel("Correo electrónico")
    .fill(process.env[role === "ADMIN" ? "SEED_ADMIN_EMAIL" : "SEED_STAFF_EMAIL"]!);
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill(process.env[role === "ADMIN" ? "SEED_ADMIN_PASSWORD" : "SEED_STAFF_PASSWORD"]!);
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  // Inicio por rol: ADMIN ve «Tu negocio.» y STAFF «Tu turno.».
  await expect(page.getByRole("heading", { name: role === "ADMIN" ? "Tu negocio." : "Tu turno." })).toBeVisible();
}

function guatemalaLocalTime(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guatemala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

test.beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL!;
  if (!/test/i.test(new URL(url).pathname)) throw new Error("E2E requiere una base de pruebas aislada.");
  db = new Pool({ connectionString: url });
  otherGymId = `browser-${randomBytes(8).toString("hex")}`;
  await db.query('INSERT INTO "Gym" (id, slug, name, "updatedAt") VALUES ($1, $2, $3, now())', [
    otherGymId,
    otherGymId,
    "Otro gimnasio privado",
  ]);
  await db.query(
    'INSERT INTO "User" (id, "gymId", email, name, role, "passwordHash", "updatedAt") SELECT $1, $2, $3, $4, \'ADMIN\', "passwordHash", now() FROM "User" WHERE email = $5 LIMIT 1',
    [otherGymId, otherGymId, "externo@example.test", "Usuario externo privado", process.env.SEED_ADMIN_EMAIL],
  );
});

// Cobrar en efectivo exige turno abierto. Se abre directo en la base y se cierra al terminar la prueba,
// porque otras pruebas abren su propio turno desde la interfaz.
const openedShifts: string[] = [];
async function openShift(role: "ADMIN" | "STAFF") {
  const id = `e2e-shift-${randomBytes(6).toString("hex")}`;
  await db.query(
    'INSERT INTO "CashShift" (id,"gymId","actorId","requestKey",opening) SELECT $1,u."gymId",u.id,gen_random_uuid(),0 FROM "User" u JOIN "Gym" g ON g.id=u."gymId" WHERE u.email=$2 AND g.slug=\'master-gym\'',
    [id, process.env[`SEED_${role}_EMAIL`]],
  );
  openedShifts.push(id);
}
test.afterEach(async () => {
  if (!db || !openedShifts.length) return;
  await db.query(
    'UPDATE "CashShift" SET "closedAt"=now(),expected=opening,counted=opening,difference=0 WHERE id=ANY($1::text[]) AND "closedAt" IS NULL',
    [openedShifts.splice(0)],
  );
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
  await page.screenshot({
    path: path.resolve("test-results/login-desktop.png"),
    fullPage: true,
    animations: "disabled",
  });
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
  await expect(page.getByRole("heading", { name: "Tu negocio." })).toBeVisible();
  await page.screenshot({
    path: path.resolve("test-results/dashboard-desktop.png"),
    fullPage: true,
    animations: "disabled",
  });
  // Las cuentas del equipo viven en Empleados (Ajustes ya no las lista); nunca las de otro gimnasio.
  await page.getByRole("link", { name: "Empleados", exact: true }).click();
  await expect(page).toHaveURL(/\/empleados$/);
  await expect(page.getByText(process.env.SEED_STAFF_EMAIL!).first()).toBeVisible();
  await expect(page.getByText("Usuario externo privado")).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/\/empleados$/);
  expect(runtimeErrors).toEqual([]);
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/admin/users")).status()).toBe(401);
  const persisted = await db.query('SELECT count(*) FROM "Session" WHERE "tokenHash" = $1', [
    createHash("sha256").update(cookie!.value).digest("hex"),
  ]);
  expect(persisted.rows[0].count).toBe("0");
});

test("STAFF cannot open ADMIN routes and mobile navigation remains usable", async ({ page }) => {
  await login(page, "STAFF");
  await expect(page.getByRole("link", { name: "Ajustes", exact: true })).toHaveCount(0);
  await expect(page.getByText("Usuarios del equipo", { exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/admin/users")).status()).toBe(403);
  await page.goto("/configuracion");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Más" })).toBeVisible();
  await expect(page.locator("#main-navigation")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({
    path: path.resolve("test-results/dashboard-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Más" }).click();
  await expect(
    page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Inicio", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Navegación principal" })).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  expect(await page.locator("#main-navigation").evaluate((element) => element.contains(document.activeElement))).toBe(
    true,
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Más" })).toHaveAttribute("aria-expanded", "false");
});

test("member portal creates an account, changes the temporary password, records a routine and books a class", async ({
  page,
  context,
}) => {
  const suffix = randomBytes(6).toString("hex").toUpperCase();
  const id = `portal-${suffix}`;
  const code = `SOCIO-${suffix}`;
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const weekday = Number(
    (await db.query("SELECT EXTRACT(ISODOW FROM now() AT TIME ZONE 'America/Guatemala')::int AS day")).rows[0].day,
  );
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
    [id, gym, code, "Socio", "Portal", "55550091"],
  );
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,50,now())',
    [id, gym, `Plan ${id}`],
  );
  await db.query(
    'INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$1,$1,$3,(now() AT TIME ZONE \'America/Guatemala\')::date,((now() AT TIME ZONE \'America/Guatemala\')::date+30),50,\'ACTIVE\',$4)',
    [id, gym, `Plan ${id}`, crypto.randomUUID()],
  );
  let routineId = "";
  let classId = "";
  try {
    await login(page, "STAFF");
    await page.goto(`/clientes/${id}`);
    await page.getByRole("button", { name: "Generar contraseña temporal" }).click();
    const temporaryPassword = await page.locator("code").innerText();
    expect(temporaryPassword.length).toBeGreaterThan(20);

    await page.goto(`/rutinas?q=${encodeURIComponent(code)}`);
    await page.locator('select[name="customerId"]').selectOption(id);
    await page.getByLabel("Nombre de rutina").fill("Rutina E2E");
    await page.getByLabel("Día").selectOption(String(weekday));
    await page.getByLabel("Ejercicio").fill("Sentadilla");
    await page.getByLabel("Series").fill("3");
    await page.getByLabel("Repeticiones").fill("10");
    await page.getByLabel("Descanso (segundos)").fill("60");
    await page.getByRole("button", { name: "Asignar rutina" }).click();
    await expect(page.getByRole("status")).toContainText("Rutina asignada");
    routineId = (
      await db.query('SELECT id FROM "TrainingRoutine" WHERE "customerId"=$1 AND name=$2', [id, "Rutina E2E"])
    ).rows[0].id;

    await page.goto("/clases");
    await page.getByLabel("Clase").fill("Funcional E2E");
    await page.getByLabel("Entrenador").fill("Coach E2E");
    await page
      .getByLabel("Inicio (hora de Guatemala)")
      .fill(guatemalaLocalTime(new Date(Date.now() + 24 * 60 * 60 * 1000)));
    await page
      .getByLabel("Fin (hora de Guatemala)")
      .fill(guatemalaLocalTime(new Date(Date.now() + 24 * 60 * 60 * 1000 + 60 * 60 * 1000)));
    await page.getByLabel("Cupos").fill("1");
    await page.getByRole("button", { name: "Programar clase" }).click();
    await expect(page.getByRole("status")).toContainText("Clase programada");
    classId = (await db.query('SELECT id FROM "GroupClass" WHERE "gymId"=$1 AND name=$2', [gym, "Funcional E2E"]))
      .rows[0].id;

    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/socio/login");
    await page.getByLabel("Identificador del gimnasio").fill("master-gym");
    await page.getByLabel("Código de socio").fill(code);
    await page.getByLabel("Contraseña").fill(temporaryPassword);
    await page.getByRole("button", { name: "Ingresar al portal" }).click();
    await expect(page).toHaveURL(/\/socio\/cambiar-clave$/);
    const portalCookie = (await context.cookies()).find((cookie) => cookie.name === "mastergym_member_session");
    expect(portalCookie?.httpOnly).toBe(true);
    expect(portalCookie?.sameSite).toBe("Strict");
    await page.getByLabel("Contraseña temporal o actual").fill(temporaryPassword);
    await page.getByLabel("Nueva contraseña (mínimo 12 caracteres)").fill("Socio seguro 2026 E2E!");
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(page).toHaveURL(/\/socio\/rutina$/);
    await expect(page.getByRole("heading", { name: "Sentadilla" })).toBeVisible();
    await page.getByRole("button", { name: "Registrar avance" }).click();
    await expect(page.getByRole("status")).toContainText("Avance guardado");

    await page.goto("/socio/clases");
    const classCard = page.locator(".portal-record").filter({ hasText: "Funcional E2E" });
    await classCard.getByRole("button", { name: "Reservar cupo" }).click();
    await expect(classCard.getByText("Tienes una reserva.")).toBeVisible();
    await expect(classCard.getByRole("button", { name: "Cancelar reserva" })).toBeVisible();
    await classCard.getByRole("button", { name: "Cancelar reserva" }).click();
    await expect(classCard.getByRole("button", { name: "Reservar cupo" })).toBeVisible();
    await expect(classCard.getByText("Tienes una reserva.")).toHaveCount(0);
  } finally {
    await db.query(
      'DELETE FROM "MemberPortalSession" WHERE "accountId" IN (SELECT id FROM "MemberPortalAccount" WHERE "customerId"=$1)',
      [id],
    );
    await db.query('DELETE FROM "ClassReservation" WHERE "customerId"=$1', [id]);
    await db.query('DELETE FROM "RoutineProgress" WHERE "customerId"=$1', [id]);
    await db.query('DELETE FROM "TrainingRoutine" WHERE "customerId"=$1', [id]);
    await db.query('DELETE FROM "GroupClass" WHERE "gymId"=$1 AND name=$2', [gym, "Funcional E2E"]);
    await db.query('DELETE FROM "MemberPortalAccount" WHERE "customerId"=$1', [id]);
    await db.query('DELETE FROM "AuditLog" WHERE "gymId"=$1 AND "entityId" = ANY($2::text[])', [
      gym,
      [id, routineId, classId].filter(Boolean),
    ]);
    await db.query('DELETE FROM "Membership" WHERE "customerId"=$1', [id]);
    await db.query('DELETE FROM "MembershipPlan" WHERE id=$1', [id]);
    await db.query('DELETE FROM "Customer" WHERE id=$1', [id]);
  }
});

test("dashboard flags an inactive member with an active membership and offers a profile follow-up", async ({
  page,
}) => {
  const suffix = randomBytes(6).toString("hex");
  const id = `risk-${suffix}`;
  const code = `RISK-${suffix}`;
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,whatsapp,"communicationConsent","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,true,now())',
    [id, gym, code, "Socio", "Inactivo", "55550002", "55550002"],
  );
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,10,now())',
    [id, gym, `Plan ${id}`],
  );
  await db.query(
    'INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$1,$1,$3,(now() AT TIME ZONE \'America/Guatemala\')::date,((now() AT TIME ZONE \'America/Guatemala\')::date+30),10,\'ACTIVE\',$4)',
    [id, gym, `Plan ${id}`, crypto.randomUUID()],
  );
  await db.query(
    'INSERT INTO "Attendance" (id,"gymId","customerId","membershipId","actorId","requestKey",source,"createdAt") SELECT $1,$2,$1,$1,id,$3,\'MANUAL\',now()-interval \'15 days\' FROM "User" WHERE "gymId"=$2 AND role=\'STAFF\' LIMIT 1',
    [id, gym, crypto.randomUUID()],
  );
  try {
    await login(page, "STAFF");
    const alert = page.locator(".attendance-risk-card");
    await expect(alert.getByText(new RegExp(code))).toBeVisible();
    await alert.getByRole("link", { name: "Motivar" }).click();
    await expect(page).toHaveURL(new RegExp(`/clientes/${id}$`));
    await expect(page.getByRole("heading", { name: "Socio Inactivo" })).toBeVisible();
  } finally {
    await db.query('DELETE FROM "Attendance" WHERE "customerId"=$1', [id]);
    await db.query('DELETE FROM "Membership" WHERE id=$1', [id]);
    await db.query('DELETE FROM "MembershipPlan" WHERE id=$1', [id]);
    await db.query('DELETE FROM "Customer" WHERE id=$1', [id]);
  }
});

test("expired and forged cookies cannot authorize a request", async ({ page, context }) => {
  await login(page, "ADMIN");
  const cookie = (await context.cookies()).find((entry) => entry.name === "mastergym_session")!;
  await db.query('UPDATE "Session" SET "expiresAt" = now() - interval \'1 minute\' WHERE "tokenHash" = $1', [
    createHash("sha256").update(cookie.value).digest("hex"),
  ]);
  expect((await page.request.get("/api/admin/users")).status()).toBe(401);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await context.addCookies([
    { name: "mastergym_session", value: randomBytes(32).toString("base64url"), url: process.env.E2E_BASE_URL! },
  ]);
  expect((await page.request.get("/api/admin/users")).status()).toBe(401);
});

test("cross-origin login POST cannot create a persisted session", async ({ page }) => {
  const before = await db.query('SELECT count(*) FROM "Session"');
  await page.goto("/login");
  let intercepted = false;
  await page.route("**/login**", async (route) => {
    if (route.request().method() === "POST") {
      intercepted = true;
      await route.continue({ headers: { ...route.request().headers(), origin: "https://foreign.invalid" } });
    } else await route.continue();
  });
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  const submission = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await submission;
  expect(intercepted).toBe(true);
  const after = await db.query('SELECT count(*) FROM "Session"');
  expect(after.rows[0].count).toBe(before.rows[0].count);
  expect(page.url()).not.toContain("/dashboard");
});

test("ADMIN creates a plan; STAFF registers, edits and requests a pending membership", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/planes");
  await page.getByRole("button", { name: "Nuevo plan" }).click();
  const planPanel = page.getByRole("dialog", { name: "Nuevo plan" });
  await planPanel.getByLabel("Nombre del plan").fill("Mensual prueba");
  await planPanel.getByLabel("Precio en quetzales (ej. 150.00)").fill("150.25");
  await planPanel.getByRole("button", { name: "Crear plan" }).click();
  await expect(page.locator(".plan-card")).toContainText("Mensual prueba");
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "STAFF");
  await page.goto("/planes");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/clientes/nuevo");
  await page.getByLabel("Primer nombre", { exact: true }).fill("Cliente prueba");
  await page.getByLabel("Primer apellido", { exact: true }).fill("Recepcion");
  await page.getByLabel("Teléfono", { exact: true }).fill("55554321");
  await page.getByRole("button", { name: "Agregar cliente", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cliente prueba Recepcion" })).toBeVisible();
  // Los datos se editan en el panel «Editar datos del cliente» de la ficha.
  await page
    .locator(".record-card", { has: page.getByRole("heading", { name: "Datos del cliente" }) })
    .getByRole("button", { name: "Editar", exact: true })
    .click();
  const editPanel = page.getByRole("dialog", { name: "Editar datos del cliente" });
  await editPanel.getByLabel("Observaciones").fill("Datos actualizados");
  await editPanel.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await db.query('SELECT notes FROM "Customer" WHERE id=$1', [page.url().split("/").pop()!])).rows[0]?.notes,
    )
    .toBe("Datos actualizados");
  await page.reload();
  await expect(page.getByRole("paragraph").filter({ hasText: /^Datos actualizados$/ })).toBeVisible();
  await page.getByRole("button", { name: "Solicitud sin cobro" }).click();
  await page
    .getByRole("dialog", { name: "Solicitar membresía o renovación" })
    .getByRole("button", { name: "Crear solicitud" })
    .click();
  await expect(page.getByRole("cell", { name: "Pendiente de pago", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Q 150.25", exact: true })).toBeVisible();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({
    path: path.resolve("test-results/customer-profile.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("STAFF enrolls and charges on one screen; only confirmed cash grants access", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const suffix = randomBytes(4).toString("hex");
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,125.50,now())',
    [`flow-${suffix}`, gym, `flow-${suffix}`],
  );
  await openShift("STAFF");
  await login(page, "STAFF");
  await page.goto("/clientes/nuevo");
  await page.getByLabel("Primer nombre", { exact: true }).fill("Flujo");
  await page.getByLabel("Primer apellido", { exact: true }).fill(suffix);
  await page
    .getByLabel("Teléfono", { exact: true })
    .fill(`4${parseInt(suffix, 16).toString().padStart(10, "0").slice(-7)}`);
  await page.getByRole("button", { name: new RegExp(`flow-${suffix}`) }).click();
  await expect(page.getByText("Total: Q 125.50", { exact: true })).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/enrollment.png"), fullPage: true });
  await page.getByRole("checkbox", { name: /Confirmo haber recibido/ }).check();
  await page.getByRole("button", { name: "Inscribir y cobrar" }).click();
  await expect(page).toHaveURL(/\/pagos\/[^/]+$/);
  const saved = (
    await db.query(
      'SELECT c.code,m.status,p.status AS payment,p.amount::text AS amount FROM "Customer" c JOIN "Membership" m ON m."customerId"=c.id JOIN "Payment" p ON p."membershipId"=m.id WHERE c."lastName"=$1',
      [suffix],
    )
  ).rows;
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ status: "ACTIVE", payment: "CONFIRMED", amount: "125.50" });
  await page.goto("/acceso");
  await page.getByLabel("Modo de lectura").selectOption("MANUAL");
  await page.getByLabel("Código de cliente", { exact: true }).last().fill(saved[0].code);
  await page.getByRole("button", { name: "Verificar y registrar" }).click();
  await expect(page.getByRole("heading", { name: "Ingreso registrado", exact: true })).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/access-ok.png"), fullPage: true });
});

test("QR download, printing, camera decoding, USB input, revocation and ADMIN exception", async ({ page }) => {
  const id = `access-${randomBytes(6).toString("hex")}`;
  const token = randomBytes(32).toString("base64url");
  const code = `MG-${id.toUpperCase()}`;
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [id, gym, code, "Acceso", "Fixture", "55558888", token],
  );
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [id + "foreign", otherGymId, "FOREIGN", "Privado", "Fixture", "55558888", randomBytes(32).toString("base64url")],
  );
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,1,10,now())',
    [id, gym, "Access fixture"],
  );
  // Paid ACTIVE membership is a test fixture, never created in the operational database.
  await db.query(
    'INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$1,$1,$3,(now() AT TIME ZONE \'America/Guatemala\')::date,(now() AT TIME ZONE \'America/Guatemala\')::date,10,\'ACTIVE\',$4)',
    [id, gym, "Access fixture", crypto.randomUUID()],
  );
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
  await page.getByRole("button", { name: "Emitir tarjeta" }).click();
  const cardCredential = await page.getByLabel("Código de tarjeta").inputValue();
  expect(cardCredential).toMatch(/^MGC1:[A-Za-z0-9_-]{43}$/);
  expect((await db.query('SELECT "cardTokenHash" FROM "Customer" WHERE id=$1', [id])).rows[0].cardTokenHash).toBe(
    createHash("sha256").update(cardCredential).digest("hex"),
  );
  await page.getByRole("link", { name: "Imprimir credencial" }).click();
  await page.locator("img[alt='Credencial QR']").evaluate(async (image) => {
    await (image as HTMLImageElement).decode();
  });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.screenshot({ path: path.resolve("test-results/qr-print.png"), fullPage: true, animations: "disabled" });
  await page.emulateMedia({ media: "screen" });
  await page.goto("/acceso");
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await page.getByRole("button", { name: "Abrir cámara" }).click();
  await expect(page.getByText(/No se pudo abrir la cámara/)).toBeVisible();
  // Optical pipeline uses a real PNG through a synthetic video track, not a mocked decoder.
  await page.evaluate((customerId) => {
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
  await page.getByRole("button", { name: "Abrir cámara" }).click();
  await expect(page.getByRole("heading", { name: "Ingreso registrado", exact: true })).toBeVisible();
  expect(await page.locator("video").evaluate((video) => (video as HTMLVideoElement).srcObject === null)).toBe(true);
  // A USB reader behaves as keyboard text followed by Enter.
  await page.getByLabel("Contenido del QR").fill(`MG1:${token}`);
  await page.getByLabel("Contenido del QR").press("Enter");
  await expect(page.getByRole("heading", { name: "Visita ya registrada" })).toBeVisible();
  expect((await db.query('SELECT count(*) FROM "Attendance" WHERE "customerId"=$1', [id])).rows[0].count).toBe("1");
  await db.query('UPDATE "Attendance" SET "createdAt"=now()-interval \'2 minutes\' WHERE "customerId"=$1', [id]);
  await page.getByLabel("Modo de lectura").selectOption("CARD");
  await page.getByLabel("Código de tarjeta").fill(cardCredential);
  await page.getByLabel("Código de tarjeta").press("Enter");
  await expect(page.getByRole("heading", { name: "Ingreso registrado", exact: true })).toBeVisible();
  expect(
    (await db.query('SELECT source FROM "Attendance" WHERE "customerId"=$1 ORDER BY "createdAt" DESC LIMIT 1', [id]))
      .rows[0].source,
  ).toBe("CARD");
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "ADMIN");
  await page.goto(`/clientes/${id}`);
  // Las revocaciones piden confirmación en el diálogo propio de la aplicación (no en el confirm del navegador).
  await page.getByRole("button", { name: "Revocar tarjeta" }).click();
  await page
    .getByRole("dialog", { name: "¿Revocar la tarjeta?" })
    .getByRole("button", { name: "Revocar tarjeta" })
    .click();
  await expect(page.getByRole("button", { name: "Emitir tarjeta" })).toBeVisible();
  await page.getByText("Rotar o revocar código", { exact: true }).click();
  await page.getByRole("button", { name: "Revocar QR", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Revocar el QR?" }).getByRole("button", { name: "Revocar QR" }).click();
  await expect(page.getByText("Sin QR vigente.")).toBeVisible();
  expect((await page.request.get(`/api/customers/${id}/qr`)).status()).toBe(404);
  await page.goto("/acceso");
  await page.getByLabel("Modo de lectura").selectOption("QR");
  await page.getByLabel("Contenido del QR").fill(`MG1:${token}`);
  await page.getByLabel("Contenido del QR").press("Enter");
  await expect(page.getByText(/Código inválido, revocado/)).toBeVisible();
  await page.getByLabel("Modo de lectura").selectOption("CARD");
  await page.getByLabel("Código de tarjeta").fill(cardCredential);
  await page.getByLabel("Código de tarjeta").press("Enter");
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
  await page.screenshot({
    path: path.resolve("test-results/access-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  await db.query('DELETE FROM "Customer" WHERE id=$1', [id + "foreign"]);
});

test("cash receipt and private transfer approval work through the browser", async ({ page }) => {
  const id = `pay-${randomBytes(6).toString("hex")}`;
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"updatedAt") VALUES ($1::text,$2,$1::text,\'Cobro\',\'Fixture\',\'55550077\',now())',
    [id, gym],
  );
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1::text,$2,$1::text,1,125.25,now())',
    [id, gym],
  );
  for (const offset of [0, 1])
    await db.query(
      'INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$3,$3,\'Cobro prueba\',(now() AT TIME ZONE \'America/Guatemala\')::date+$4::int,(now() AT TIME ZONE \'America/Guatemala\')::date+$4::int,125.25,\'PENDING\',$5)',
      [id + offset, gym, id, offset, crypto.randomUUID()],
    );
  await openShift("STAFF");
  await login(page, "STAFF");
  await page.goto(`/pagos/nuevo?membership=${id}0`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar pago" }).click();
  await expect(page.getByRole("heading", { name: "Recibo de cobro" })).toBeVisible();
  const cashId = page.url().split("/").pop()!;
  const receipt = await page.request.get(`/api/payments/${cashId}/receipt`);
  expect(receipt.status()).toBe(200);
  expect(receipt.headers()["content-type"]).toBe("image/png");
  expect((await receipt.body()).subarray(1, 4).toString()).toBe("PNG");
  await expect(page.locator(".receipt-doc-grand")).toContainText(/Total pagados*Q 125.25/);
  await expect(page.locator(".receipt-doc")).toContainText("No es factura fiscal FEL");
  await page.emulateMedia({ media: "print" });
  await page.screenshot({
    path: path.resolve("test-results/receipt-print.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.emulateMedia({ media: "screen" });
  await page.goto(`/pagos/nuevo?membership=${id}1`);
  await page.getByLabel("Método", { exact: true }).selectOption("TRANSFER");
  await page.getByLabel("Referencia bancaria").fill("BANK-E2E");
  await page.getByLabel(/Comprobante \(PNG/).setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar pago" }).click();
  await expect(page.getByText("Pendiente de aprobación", { exact: true })).toBeVisible();
  const transferId = page.url().split("/").pop()!;
  expect((await page.request.get(`/api/payments/${transferId}/receipt`)).status()).toBe(404);
  expect((await page.request.get(`/api/payments/${transferId}/evidence`)).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Guardar decisión" })).toHaveCount(0);
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  expect((await page.request.get(`/api/payments/${transferId}/evidence`)).status()).toBe(401);
  await login(page, "ADMIN");
  await page.goto("/notificaciones");
  await page.getByRole("link", { name: /BANK-E2E/ }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Guardar decisión" }).click();
  await expect(page.getByRole("heading", { name: "Recibo de cobro" })).toBeVisible();
  expect((await db.query('SELECT status FROM "Membership" WHERE id=$1', [id + 1])).rows[0].status).toBe("ACTIVE");
  await page.screenshot({
    path: path.resolve("test-results/payment-confirmed.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("inventory product entry and cash sale persist through the browser", async ({ page }) => {
  test.setTimeout(60000);
  const name = `Bebida ${randomBytes(4).toString("hex")}`;
  await login(page, "ADMIN");
  await page.goto("/inventario");
  await page.getByRole("button", { name: "Nuevo producto", exact: true }).click();
  const form = page.locator(".quick-entry-form");
  await form.getByLabel("Nombre del producto").fill(name);
  await form.getByLabel("Categoría").fill("Bebidas");
  await form.getByLabel("Costo", { exact: true }).fill("2.10");
  await form.getByLabel("Precio de venta", { exact: true }).fill("5.25");
  await form.getByLabel(/Foto del producto/).setInputFiles({
    name: "bebida.png",
    mimeType: "image/png",
    buffer: await sharp({ create: { width: 8, height: 8, channels: 3, background: "#12805a" } })
      .png()
      .toBuffer(),
  });
  await form.getByRole("button", { name: "Agregar producto", exact: true }).click();
  const product = page.locator("details").filter({ has: page.locator("summary", { hasText: name }) });
  await expect(product).toBeVisible();
  await product.locator("summary").click();
  await product.getByLabel("Cantidad (+ entrada / − salida)").fill("10");
  await product.getByLabel("Motivo (mínimo 10 caracteres)").fill("Compra inicial verificada");
  await product.getByRole("button", { name: "Registrar movimiento" }).click();
  await expect(product.locator("summary .product-summary-stock strong")).toHaveText("10");
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await openShift("STAFF");
  await login(page, "STAFF");
  await page.goto("/ventas");
  const tile = page.getByRole("button", { name: `Agregar ${name}`, exact: true });
  const source = await tile.locator("img").getAttribute("src");
  expect((await page.request.get(source!)).headers()["content-type"]).toBe("image/png");
  await tile.click();
  const search = page.getByLabel("Buscar producto");
  await search.fill(name);
  await search.press("Enter");
  await expect(search).toHaveValue("");
  await expect(page.getByLabel(`Cantidad ${name}`, { exact: true })).toHaveValue("2");
  await page.screenshot({ path: path.resolve("test-results/pos.png"), fullPage: true });
  await expect(page.getByText("Total: Q 10.50", { exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Confirmar venta" }).click();
  await expect(page.getByRole("heading", { name: "Recibo de venta" })).toBeVisible();
  await expect(page.locator(".receipt-doc-grand")).toContainText(/Total pagados*Q 10.50/);
  const saleReceipt = await page.request.get(`/api/sales/${page.url().split("/").pop()}/receipt`);
  expect(saleReceipt.headers()["content-type"]).toBe("image/png");
  fs.writeFileSync(path.resolve("test-results/sale-receipt-image.png"), await saleReceipt.body());
  const saved = await db.query('SELECT stock FROM "Product" WHERE name=$1', [name]);
  expect(saved.rows[0].stock).toBe(8);
  await page.reload();
  expect((await db.query('SELECT stock FROM "Product" WHERE name=$1', [name])).rows[0].stock).toBe(8);
  await page.screenshot({ path: path.resolve("test-results/sale-receipt.png"), fullPage: true });
  await page.goto("/inventario");
  await expect(page).not.toHaveURL(/\/inventario$/);
});

test("product transfer evidence approval and rejection", async ({ page, request }) => {
  test.setTimeout(90000);
  const id = `transfer-${randomBytes(6).toString("hex")}`;
  await db.query(
    'INSERT INTO "Product" (id,"gymId",sku,name,category,cost,price,stock) SELECT $1::text,id,$1::text,$1::text,\'Test\',0.10,0.30,10 FROM "Gym" WHERE slug=\'master-gym\'',
    [id],
  );
  await login(page, "STAFF");
  const submit = async () => {
    await page.goto("/ventas");
    await page.getByRole("button", { name: `Agregar ${id}`, exact: true }).click();
    await page.getByLabel(`Cantidad ${id}`, { exact: true }).fill("3");
    await page.getByRole("button", { name: "Transferencia", exact: true }).click();
    await page.getByLabel("Referencia", { exact: true }).fill(id);
    await page.getByLabel("Comprobante PNG, JPG o WebP (máximo 2 MB)").setInputFiles({
      name: "proof.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await page.getByRole("button", { name: "Registrar transferencia pendiente" }).click();
    await expect(page.getByRole("heading", { name: "Solicitud de venta" })).toBeVisible();
    return page.url().split("/").pop()!;
  };
  const sale = await submit();
  await expect(page.getByRole("button", { name: "Aprobar transferencia" })).toHaveCount(0);
  expect((await db.query('SELECT stock,"reservedStock" FROM "Product" WHERE id=$1', [id])).rows[0]).toEqual({
    stock: 10,
    reservedStock: 3,
  });
  expect((await request.get(`/api/sales/${sale}/evidence`)).status()).toBe(401);
  const proof = await page.request.get(`/api/sales/${sale}/evidence`);
  expect(proof.status()).toBe(200);
  expect(proof.headers()["cache-control"]).toBe("private, no-store");
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "ADMIN");
  await page.goto("/notificaciones");
  await page.getByRole("link", { name: new RegExp(`Revisar venta por transferencia ${id}`) }).click();
  await page.getByRole("button", { name: "Aprobar transferencia", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recibo de venta" })).toBeVisible();
  expect((await db.query('SELECT stock,"reservedStock" FROM "Product" WHERE id=$1', [id])).rows[0]).toEqual({
    stock: 7,
    reservedStock: 0,
  });
  await submit();
  await page.getByLabel("Motivo de rechazo (mínimo 10 caracteres)").fill("No se recibió la transferencia");
  await page.getByRole("button", { name: "Rechazar transferencia" }).click();
  await expect(page.getByText("Transferencia · Rechazada: reserva liberada", { exact: true })).toBeVisible();
  expect((await db.query('SELECT stock,"reservedStock" FROM "Product" WHERE id=$1', [id])).rows[0]).toEqual({
    stock: 7,
    reservedStock: 0,
  });
});

test("audited compensation forms preserve receipts and update membership stock cash and reports", async ({ page }) => {
  test.setTimeout(90000);
  const id = `refund-${randomBytes(6).toString("hex")}`;
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"updatedAt") VALUES ($1::text,$2,$1::text,\'Refund\',\'Fixture\',\'55550077\',now())',
    [id, gym],
  );
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1::text,$2,$1::text,1,10,now())',
    [id, gym],
  );
  await db.query(
    'INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1::text,$2,$1::text,$1::text,\'Refund test\',(now() AT TIME ZONE \'America/Guatemala\')::date,(now() AT TIME ZONE \'America/Guatemala\')::date,10,\'PENDING\',$3)',
    [id, gym, crypto.randomUUID()],
  );
  await db.query(
    'INSERT INTO "Product" (id,"gymId",sku,name,category,cost,price,stock) VALUES ($1::text,$2,$1::text,$1::text,\'Test\',0.10,2.50,10)',
    [id, gym],
  );
  await openShift("STAFF");
  await login(page, "STAFF");
  await page.goto(`/pagos/nuevo?membership=${id}`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar pago" }).click();
  await expect(page.getByRole("heading", { name: "Recibo de cobro" })).toBeVisible();
  const paymentId = page.url().split("/").pop()!;
  await expect(page.getByText("Registrar anulación o devolución", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "ADMIN");
  await page.goto("/caja");
  await page.getByLabel("Fondo inicial Q", { exact: true }).fill("20");
  await page.getByRole("button", { name: "Abrir turno", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mi turno abierto" })).toBeVisible();
  await page.goto(`/pagos/${paymentId}`);
  await page.getByText("Registrar anulación o devolución", { exact: true }).click();
  await page.getByLabel("Importe a devolver Q").fill("10.01");
  await page.getByLabel("Motivo de compensación").fill("Devolución acordada con el cliente");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar compensación", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "supera el importe" })).toBeVisible();
  await page.getByLabel("Importe a devolver Q").fill("4.00");
  await page.getByLabel("Motivo de compensación").fill("Devolución acordada con el cliente");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar compensación", exact: true }).click();
  await expect(page.locator(".comp-summary")).toContainText(/Reintegrados*Q 4.00/);
  expect((await db.query('SELECT status FROM "Membership" WHERE id=$1', [id])).rows[0].status).toBe("ACTIVE");
  await expect(page.locator(".receipt-doc-totals")).toContainText(/Neto vigentes*Q 6.00/);
  expect((await page.request.get(`/api/payments/${paymentId}/receipt`)).status()).toBe(200);
  // Reload gives a fresh revision/key for an intentional second partial refund.
  await page.reload();
  await page.getByText("Registrar anulación o devolución", { exact: true }).click();
  await page.getByLabel("Importe a devolver Q").fill("6.00");
  await page.getByLabel("Motivo de compensación").fill("Devolución final acordada con cliente");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar compensación", exact: true }).click();
  await expect(page.locator(".comp-summary")).toContainText(/Reintegrados*Q 10.00/);
  expect((await db.query('SELECT status FROM "Membership" WHERE id=$1', [id])).rows[0].status).toBe("CANCELLED");
  expect((await db.query('SELECT status FROM "Payment" WHERE id=$1', [paymentId])).rows[0].status).toBe("CONFIRMED");
  await page.goto("/ventas");
  await page.getByRole("button", { name: `Agregar ${id}`, exact: true }).click();
  await page.getByLabel(`Cantidad ${id}`, { exact: true }).fill("4");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Confirmar venta", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recibo de venta" })).toBeVisible();
  const saleId = page.url().split("/").pop()!;
  await page.getByText("Registrar anulación o devolución", { exact: true }).click();
  await page.getByLabel("Operación compensatoria", { exact: true }).selectOption("VOID");
  await page.getByLabel("Motivo de compensación").fill("Anulación con productos recuperados");
  await page.getByRole("checkbox").nth(0).check();
  await page.getByRole("checkbox").nth(1).check();
  await page.getByRole("button", { name: "Registrar compensación", exact: true }).click();
  await expect(page.locator(".comp-state")).toHaveText("Cobro anulado");
  await page.reload();
  expect((await db.query('SELECT stock FROM "Product" WHERE id=$1', [id])).rows[0].stock).toBe(10);
  expect(
    (
      await db.query(
        'SELECT count(*)::int AS count FROM "Compensation" c JOIN "SalePayment" p ON c."salePaymentId"=p.id WHERE p."saleId"=$1',
        [saleId],
      )
    ).rows[0].count,
  ).toBe(1);
  const report = await page.request.get("/api/reports");
  expect(report.status()).toBe(200);
  expect(await report.text()).toContain("-10.00");
  await page.goto("/caja");
  await expect(page.getByRole("heading", { name: "Efectivo esperado: Q 10.00", exact: true })).toBeVisible();
  await page.getByLabel("Efectivo contado Q", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Cerrar turno", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Abrir mi turno", exact: true })).toBeVisible();
});

test("ADMIN corrects a closed cash count with original audit and separate report preserved", async ({ page }) => {
  test.setTimeout(60000);
  await login(page, "STAFF");
  await page.goto("/caja");
  await page.getByLabel("Fondo inicial Q", { exact: true }).fill("37.25");
  await page.getByRole("button", { name: "Abrir turno", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mi turno abierto" })).toBeVisible();
  await page.getByLabel("Efectivo contado Q", { exact: true }).fill("36.25");
  await page.getByLabel("Observación (obligatoria si hay diferencia)").fill("Faltante observado al cerrar turno");
  await page.getByRole("button", { name: "Cerrar turno", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Abrir mi turno", exact: true })).toBeVisible();
  const result = await db.query(
    'SELECT s.* FROM "CashShift" s JOIN "User" u ON u.id=s."actorId" JOIN "Gym" g ON g.id=s."gymId" WHERE u.email=$1 AND g.slug=\'master-gym\' AND s.opening=37.25 ORDER BY s."openedAt" DESC LIMIT 1',
    [process.env.SEED_STAFF_EMAIL],
  );
  const original = result.rows[0],
    id = original.id;
  const detail = page.locator("details").filter({ has: page.locator("summary", { hasText: id }) });
  await detail.locator("summary").click();
  await expect(page.getByRole("button", { name: "Registrar corrección de cierre" })).toHaveCount(0);
  expect((await page.request.get("/api/reports?view=cash")).status()).toBe(403);
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "ADMIN");
  await page.goto("/caja");
  await detail.locator("summary").click();
  await detail.getByLabel("Contado corregido Q", { exact: true }).fill("38.25");
  await detail.getByLabel("Motivo de corrección (mínimo 10 caracteres)").fill("Reconteo documentado de efectivo");
  await detail.getByRole("button", { name: "Registrar corrección de cierre" }).click();
  await expect(detail.getByText(/Contado vigente: Q 38.25/)).toBeVisible();
  expect((await db.query('SELECT * FROM "CashShift" WHERE id=$1', [id])).rows[0]).toEqual(original);
  const corrections = await db.query('SELECT id FROM "CashClosingCorrection" WHERE "cashShiftId"=$1', [id]);
  expect(corrections.rows).toHaveLength(1);
  expect(
    (
      await db.query(
        'SELECT count(*)::int AS count FROM "AuditLog" WHERE "entityId"=$1 AND action=\'CASH_CLOSING_CORRECTED\'',
        [corrections.rows[0].id],
      )
    ).rows[0].count,
  ).toBe(1);
  await page.reload();
  await detail.locator("summary").click();
  await expect(detail.getByText(/Contado Q 36.25/).first()).toBeVisible();
  const csv = await page.request.get("/api/reports?view=cash");
  expect(csv.status()).toBe(200);
  const text = await csv.text();
  expect(text).toContain(id);
  expect(text).toContain("36.25");
  expect(text).toContain("38.25");
  expect(text).toContain("Reconteo documentado de efectivo");
  const income = await page.request.get("/api/reports");
  expect(await income.text()).not.toContain(corrections.rows[0].id);
  await page.goto("/reportes");
  await expect(page.getByRole("heading", { name: "Cierres del periodo: original y vigente" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: id });
  await expect(row).toContainText("Q 36.25 / Q 38.25");
  await expect(row).toContainText("Q -1.00 / Q 1.00");
});

test("cash opening closing and protected commercial export", async ({ page }) => {
  await login(page, "STAFF");
  await page.goto("/caja");
  await page.getByLabel("Fondo inicial Q", { exact: true }).fill("100.25");
  await page.getByRole("button", { name: "Abrir turno", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mi turno abierto" })).toBeVisible();
  await page.getByLabel("Efectivo contado Q", { exact: true }).fill("99.25");
  await page.getByRole("button", { name: "Cerrar turno", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Explica la diferencia" })).toBeVisible();
  await page.getByLabel("Efectivo contado Q", { exact: true }).fill("99.25");
  await page.getByLabel("Observación (obligatoria si hay diferencia)").fill("Diferencia verificada de un quetzal");
  await page.getByRole("button", { name: "Cerrar turno", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Abrir mi turno" })).toBeVisible();
  expect((await page.request.get("/api/reports")).status()).toBe(403);
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "ADMIN");
  await page.goto("/reportes");
  await expect(page.getByRole("heading", { name: "Reportes comerciales" })).toBeVisible();
  const exportFile = await page.request.get("/api/reports");
  expect(exportFile.status()).toBe(200);
  expect(await exportFile.text()).toContain("Importe GTQ");
  expect((await page.request.get("/api/reports?from=invalid")).status()).toBe(400);
  await page.screenshot({ path: path.resolve("test-results/reports.png"), fullPage: true });
});

test("reports filters pagination mobile and print", async ({ page }) => {
  await login(page, "ADMIN");
  const marker = `reports-${randomBytes(5).toString("hex")}`;
  const actor = (await db.query('SELECT id,"gymId" FROM "User" WHERE email=$1', [process.env.SEED_ADMIN_EMAIL]))
    .rows[0];
  for (let i = 0; i < 26; i++) {
    const id = `${marker}-${String(i).padStart(2, "0")}`;
    await db.query(
      'INSERT INTO "Sale" (id,"gymId","actorId","requestKey",total,"createdAt") VALUES ($1,$2,$3,gen_random_uuid(),0.10,now())',
      [id, actor.gymId, actor.id],
    );
    await db.query(
      'INSERT INTO "SalePayment" (id,"gymId","saleId",amount,method,status,"createdAt") VALUES ($1,$2,$1,0.10,\'CASH\',\'CONFIRMED\',now())',
      [id, actor.gymId],
    );
  }
  await page.goto("/reportes");
  await page.getByLabel("Buscar cobro, turno o empleado").fill(marker);
  await page.getByLabel("Método de pago", { exact: true }).selectOption("CASH");
  await page.getByLabel("Empleado", { exact: true }).selectOption(actor.id);
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page.getByRole("heading", { name: "Ingresos con tus filtros: Q 2.60", exact: true })).toBeVisible();
  const section = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Detalle de movimientos", exact: true }) });
  await expect(section.locator("tbody tr")).toHaveCount(25);
  await page.getByRole("link", { name: "Siguiente", exact: true }).click();
  await expect(section.locator("tbody tr")).toHaveCount(1);
  const response = await page.request.get(
    (await page.getByRole("link", { name: "Descargar detalle CSV" }).getAttribute("href"))!,
  );
  expect(response.status()).toBe(200);
  expect((await response.text()).trim().split("\r\n")).toHaveLength(27);
  expect((await page.request.get("/api/reports?method=CARD")).status()).toBe(400);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".sidebar")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: path.resolve("test-results/reports-step6-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1123, height: 794 });
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Aplicar filtros" })).toBeHidden();
  await expect(section.getByRole("heading", { name: "Detalle de movimientos" })).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/reports-step6-print.png"), fullPage: true });
  await page.emulateMedia({ media: "screen" });
  await page.goto("/reportes?from=2026-02-30");
  await expect(page.getByRole("alert").filter({ hasText: "fechas válidas" })).toBeVisible();
  await page.getByRole("link", { name: "Restablecer filtros" }).click();
  await expect(page.getByRole("heading", { name: "Reportes comerciales" })).toBeVisible();
});

test("passkey registration login revocation and fallback", async ({ page, context }) => {
  test.setTimeout(60000);
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  try {
    await login(page, "ADMIN");
    await page.goto("/cuenta");
    await page.getByLabel("Nombre del dispositivo").fill("Prueba virtual");
    await page.getByLabel("Contraseña actual para activarlo").fill(process.env.SEED_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: "Activar rostro o huella en este dispositivo", exact: true }).click();
    await expect(page.getByRole("button", { name: "Quitar Prueba virtual" })).toBeVisible();
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.getByRole("button", { name: "Entrar con rostro o huella", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto("/cuenta");
    await page.getByRole("button", { name: "Quitar Prueba virtual" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Quitar dispositivo" }).click();
    await expect(page.getByRole("button", { name: "Quitar Prueba virtual" })).toHaveCount(0);
  } finally {
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
    await cdp.detach();
  }
});

test("private customer photo upload authenticated read and removal", async ({ page, request }) => {
  const id = `photo-${randomBytes(5).toString("hex")}`;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"updatedAt") SELECT $1::text,id,$1::text,\'Foto\',\'Privada\',\'55551234\',now() FROM "Gym" WHERE slug=\'master-gym\'',
    [id],
  );
  await login(page, "STAFF");
  await page.goto(`/clientes/${id}`);
  const form = page.locator("form").filter({ has: page.locator('input[name="operation"][value="customer-photo"]') });
  await form.locator('input[type="file"]').setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aT1sAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await form.getByRole("button", { name: "Guardar foto" }).click();
  // La foto se muestra en la cabecera (avatar) y en su sección.
  await expect(page.getByAltText("Foto del cliente").first()).toBeVisible();
  expect((await page.request.get(`/api/customers/${id}/photo`)).status()).toBe(200);
  expect((await request.get(`/api/customers/${id}/photo`)).status()).toBe(401);
  await form.getByLabel("Eliminar foto actual").check();
  await form.getByRole("button", { name: "Guardar foto" }).click();
  await expect(page.getByAltText("Foto del cliente")).toHaveCount(0);
  expect((await page.request.get(`/api/customers/${id}/photo`)).status()).toBe(404);
});

test("ADMIN manages employees and STAFF cannot access the page", async ({ page }) => {
  test.setTimeout(60000);
  const email = `employee-${randomBytes(5).toString("hex")}@example.test`;
  const initial = randomBytes(24).toString("hex"),
    replacement = randomBytes(24).toString("hex");
  await login(page, "ADMIN");
  await page.goto("/empleados");
  await page.getByRole("button", { name: "Nuevo empleado" }).click();
  const create = page
    .getByRole("dialog", { name: "Nuevo empleado" })
    .locator("form")
    .filter({ has: page.locator('input[name="mode"][value="create"]') });
  await create.getByLabel("Nombre", { exact: true }).fill("Empleado de prueba");
  await create.getByLabel("Correo electrónico", { exact: true }).fill(email);
  await create.getByLabel("Nueva contraseña (12–128 caracteres)").fill(initial);
  await create.getByRole("button", { name: "Crear empleado" }).click();
  const detail = page.locator(".row-item", { hasText: email });
  await expect(detail).toBeVisible();
  await detail.getByRole("button", { name: "Editar" }).click();
  const reset = page
    .getByRole("dialog", { name: /^Editar a / })
    .locator("form")
    .filter({ has: page.locator('input[name="mode"][value="password"]') });
  await reset.getByLabel("Nueva contraseña (12–128 caracteres)").fill(replacement);
  await reset.getByRole("button", { name: "Restablecer contraseña" }).click();
  await expect(page).toHaveURL(/\/empleados$/);
  await expect(detail).toBeVisible();
  // Al guardar cambia updatedAt y el panel se vuelve a montar cerrado: esa es la señal de que la acción terminó.
  await expect(page.getByRole("dialog", { name: /^Editar a / })).toBeHidden();
  if (!(await page.getByRole("dialog", { name: /^Editar a / }).isVisible()))
    await detail.getByRole("button", { name: "Editar" }).click();
  const edit = page
    .getByRole("dialog", { name: /^Editar a / })
    .locator("form")
    .filter({ has: page.locator('input[name="mode"][value="edit"]') });
  await edit.getByLabel("Cuenta activa", { exact: true }).uncheck();
  await edit.getByRole("button", { name: "Guardar empleado" }).click();
  await expect(detail).toContainText("Inactivo");
  expect((await db.query('SELECT "isActive" FROM "User" WHERE email=$1', [email])).rows[0].isActive).toBe(false);
  await page.screenshot({ path: path.resolve("test-results/employees.png"), fullPage: true });
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "STAFF");
  await page.goto("/empleados");
  await expect(page).toHaveURL(/\/dashboard/);
});

test("WhatsApp prepares a draft without sending and records a manual declaration", async ({ page }) => {
  const id = `wa-${randomBytes(5).toString("hex")}`;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,whatsapp,"communicationConsent","updatedAt") SELECT $1::text,id,$1::text,\'Mensaje\',\'Prueba\',\'55551234\',\'55551234\',true,now() FROM "Gym" WHERE slug=\'master-gym\'',
    [id],
  );
  await login(page, "STAFF");
  await page.goto(`/clientes/${id}`);
  await page.getByText("Mensaje personalizado").click();
  await page.getByLabel("Mensaje para revisar").fill("Hola, este texto es un borrador.");
  await page.getByRole("button", { name: "Preparar mensaje", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mensaje preparado" })).toBeVisible();
  await expect(page.getByText("Pendiente de envío manual", { exact: true })).toBeVisible();
  const messageId = page.url().split("/").pop()!;
  const response = await page.request.get(`/api/messages/${messageId}/open`, { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers().location).toContain("https://wa.me/50255551234?text=");
  expect((await db.query('SELECT status FROM "AssistedMessage" WHERE id=$1', [messageId])).rows[0].status).toBe(
    "PREPARED",
  );
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar resultado" }).click();
  await expect(page.getByText("Envío declarado, no verificado por WhatsApp", { exact: true })).toBeVisible();
  await page.screenshot({ path: path.resolve("test-results/assisted-message.png"), fullPage: true });
});
