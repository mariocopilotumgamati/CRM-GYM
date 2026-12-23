import { expect, test, type Page } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

test.skip(
  process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL,
  "Se ejecuta con test:integration -- --simple-ui.",
);
const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const suffix = randomUUID().slice(0, 8);
const day = (offset: number) => new Date(Date.now() - 6 * 3600000 + offset * 86400000).toISOString().slice(0, 10);

test.afterAll(async () => {
  await db.end();
});

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
  await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
}

test("clientes: búsqueda y filtros al instante, tarjetas, resumen lateral y alta en panel", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const seed = async (key: string, first: string, membership?: number) => {
    const id = `dir-${key}-${suffix}`;
    await db.query(
      'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
      [
        id,
        gym,
        `MG-${key}${suffix}`.toUpperCase(),
        first,
        `Dir${suffix}`,
        key === "a" ? "55551234" : key === "b" ? "55551235" : "55551236",
        randomUUID().replaceAll("-", ""),
      ],
    );
    if (membership !== undefined) {
      await db.query(
        'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,100,now()) ON CONFLICT DO NOTHING',
        [`plan-${suffix}`, gym, `Plan ${suffix}`],
      );
      await db.query(
        'INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$1,$3,$4,$5::date,$6::date,100,\'ACTIVE\',$7)',
        [id, gym, `plan-${suffix}`, `Plan ${suffix}`, day(-20), day(membership), randomUUID()],
      );
    }
  };
  await seed("a", "Soon", 3);
  await seed("b", "Later", 25);
  await seed("c", "Never");
  await login(page);
  await page.goto("/clientes");
  const rows = page.locator("tbody tr");
  await page.getByLabel("Buscar clientes").fill(`Dir${suffix}`);
  await expect(rows).toHaveCount(3);
  await expect(page).toHaveURL(new RegExp(`q=Dir${suffix}`));
  await page.getByRole("button", { name: /^Por vencer/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Soon");
  // Lote C: el filtro vive en la URL y los conteos salen del servidor; sobrevive a recargar.
  await expect(page).toHaveURL(/filter=expiring/);
  await page.reload();
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Por vencer/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /^Vigentes/ }).locator(".chip-count")).toHaveText("2");
  await expect(page.getByText("Mostrando 1–1 de 1")).toBeVisible();
  await page.getByRole("button", { name: /^Todos/ }).click();
  await expect(rows).toHaveCount(3);
  await page.getByLabel("Buscar clientes").fill(`Soon Dir${suffix}`);
  await expect(rows).toHaveCount(1);
  await page.getByLabel("Buscar clientes").fill("5555 1234");
  await expect(rows.filter({ hasText: `Soon Dir${suffix}` })).toHaveCount(1);
  await page.getByLabel("Buscar clientes").fill(`Dir${suffix}`);
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: /^Por vencer/ }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: /^Vigentes/ }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: /^Todos/ }).click();
  await page.getByLabel("Buscar clientes").fill("zzz-sin-resultados");
  await expect(page.getByText("No se encontraron clientes", { exact: true })).toBeVisible();
  await page.getByLabel("Buscar clientes").fill(`Dir${suffix}`);
  await page.getByRole("button", { name: "Vista de tarjetas" }).click();
  await expect(page.locator(".customer-card")).toHaveCount(3);
  await page.getByRole("button", { name: `Ver resumen de Soon Dir${suffix}` }).click();
  const panel = page.getByRole("dialog", { name: "Resumen del cliente" });
  await expect(panel).toContainText(`Plan ${suffix}`);
  await expect(panel).toContainText("Aún no registra visitas");
  await expect(panel.getByRole("link", { name: "Renovar y cobrar" })).toHaveAttribute(
    "href",
    `/clientes/nuevo?customer=dir-a-${suffix}`,
  );
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("link", { name: `Llamar a Soon Dir${suffix}` })).toHaveAttribute("href", "tel:55551234");

  // Copiar teléfono, Markdown en observaciones del perfil.
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Vista de tabla" }).click();
  await rows.filter({ hasText: "Soon" }).getByRole("button", { name: "Copiar teléfono" }).click();
  await expect(page.getByText("Copiado").first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("55551234");
  await page.goto(`/clientes/dir-a-${suffix}`);
  await page.getByRole("button", { name: "Editar notas del cliente" }).click();
  await page.getByLabel("notas del cliente", { exact: true }).fill("Nota en línea **clave**");
  await page.getByRole("button", { name: "Guardar notas del cliente" }).click();
  await expect(page.locator(".rich-text strong").first()).toHaveText("clave");
  expect(
    (await db.query('SELECT notes, "firstName", phone, version FROM "Customer" WHERE id=$1', [`dir-a-${suffix}`]))
      .rows[0],
  ).toMatchObject({ notes: "Nota en línea **clave**", firstName: "Soon", phone: "55551234", version: 2 });
  await page.getByRole("button", { name: "Editar", exact: true }).first().click();
  await page.locator(".md-field textarea").fill("**Importante** y lista\n- [ ] llamar");
  await page.getByRole("button", { name: "Vista previa" }).click();
  await expect(page.locator(".md-preview strong")).toHaveText("Importante");
  await expect(page.locator(".md-preview input[type=checkbox]")).toBeDisabled();
  await page.goto("/clientes");
  await page.getByLabel("Buscar clientes").fill(`Dir${suffix}`);

  // Edición en línea del precio de un producto sin tocar el resto de sus datos.
  const productId = `inl-${suffix}`;
  await db.query(
    `INSERT INTO "Product" (id,"gymId",sku,name,category,cost,price,stock,barcode) VALUES ($1::text,$2,$1::text,$1::text,'Test',1.00,2.50,10,$3)`,
    [productId, gym, `BC${suffix}`],
  );
  await page.goto(`/inventario?q=${productId}`);
  await page.locator("details summary").first().click();
  await page.getByRole("button", { name: `Editar precio de ${productId}` }).click();
  await page.getByLabel(`precio de ${productId}`, { exact: true }).fill("3.75");
  await page.getByRole("button", { name: `Guardar precio de ${productId}` }).click();
  await expect
    .poll(
      async () =>
        (await db.query('SELECT price::text, name, barcode, stock, "isActive" FROM "Product" WHERE id=$1', [productId]))
          .rows[0],
      { timeout: 15000 },
    )
    .toMatchObject({ price: "3.75", name: productId, barcode: `BC${suffix}`, stock: 10, isActive: true });
  await db.query('DELETE FROM "Product" WHERE id=$1', [productId]);
  await page.goto("/clientes");
  await page.getByLabel("Buscar clientes").fill(`Dir${suffix}`);

  // Alta en el panel lateral: mismo formulario y misma acción que la pantalla de inscripción.
  await page.getByRole("button", { name: "Inscribir socio", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Inscribir socio" });
  await drawer.getByLabel("Primer nombre", { exact: true }).fill("Panel");
  await drawer.getByLabel("Primer apellido", { exact: true }).fill(`Alta${suffix}`);
  await drawer.getByLabel("Teléfono", { exact: true }).fill("55559999");
  await drawer.getByRole("button", { name: /Solo registrar/ }).click();
  await drawer.getByRole("button", { name: "Agregar cliente", exact: true }).click();
  await expect
    .poll(
      async () =>
        (
          await db.query('SELECT count(*)::int AS n FROM "Customer" WHERE "gymId"=$1 AND "lastName"=$2', [
            gym,
            `Alta${suffix}`,
          ])
        ).rows[0].n,
      { timeout: 20000 },
    )
    .toBe(1);
});

test("cobranza: clasifica vencidas, por vencer y por cobrar, y prepara el aviso sin enviarlo", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,100,now()) ON CONFLICT DO NOTHING',
    [`plan-${suffix}`, gym, `Plan ${suffix}`],
  );
  const seed = async (key: string, first: string, status: string, end: number, whatsapp: string) => {
    const id = `col-${key}-${suffix}`;
    await db.query(
      'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,whatsapp,"communicationConsent","qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,1,now())',
      [
        id,
        gym,
        `MG-C${key}${suffix}`.toUpperCase(),
        first,
        `Cob${suffix}`,
        `5556${key === "o" ? "1111" : key === "s" ? "2222" : "3333"}`,
        whatsapp,
        !!whatsapp,
        randomUUID().replaceAll("-", ""),
      ],
    );
    await db.query(
      'INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$1,$3,$4,$5::date,$6::date,100,$7,$8)',
      [id, gym, `plan-${suffix}`, `Plan ${suffix}`, day(end - 30), day(end), status, randomUUID()],
    );
    return id;
  };
  const overdue = await seed("o", "Vencida", "ACTIVE", -5, "55557777");
  await seed("s", "Pronto", "ACTIVE", 3, "");
  await seed("p", "Pendiente", "PENDING", 10, "");
  await login(page);
  await page.goto("/cobranza");
  await page.getByLabel("Buscar en cobranza").fill(`Cob${suffix}`);
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: /^Vencidas/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Venció hace 5 días");
  await page.getByRole("button", { name: /^Por cobrar/ }).click();
  await expect(rows.first().getByRole("link", { name: "Cobrar" })).toHaveAttribute(
    "href",
    `/pagos/nuevo?membership=col-p-${suffix}`,
  );
  await expect(rows.first()).toContainText("Sin WhatsApp");
  await page.getByRole("button", { name: /^Todos/ }).click();
  await rows
    .filter({ hasText: "Vencida" })
    .getByRole("button", { name: /Avisar/ })
    .click();
  await expect(page).toHaveURL(/\/mensajes\/[^/]+$/, { timeout: 15000 });
  const message = (
    await db.query('SELECT status, body, "customerId" FROM "AssistedMessage" WHERE "customerId"=$1', [overdue])
  ).rows[0];
  expect(message).toMatchObject({ status: "PREPARED", customerId: overdue });
  expect(message.body).toContain("venció el");
  await expect(page.locator(".wa-contact")).toContainText(/\+502 \d{4} \d{4}/);
  await expect(page.getByRole("link", { name: "Ficha, QR y recibos" })).toHaveCSS("text-decoration-line", "none");
});

test("importar socios: vista previa, omite duplicados y errores, importa sin consentimiento ni membresías", async ({
  page,
}) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const tail = String(Date.now()).slice(-4);
  const [p1, p2, dup] = [`5581${tail}`, `5582${tail}`, `5583${tail}`];
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [
      `imp-${suffix}`,
      gym,
      `MG-IMP${suffix}`.toUpperCase(),
      "Existente",
      `Imp${suffix}`,
      dup,
      randomUUID().replaceAll("-", ""),
    ],
  );
  const csv = `Nombre;Apellido;Teléfono;Fecha de nacimiento;Notas\nAna;Imp${suffix};${p1};15/03/1990;Prefiere mañana\nLuis;Imp${suffix};${p2};;\nOtro;Distinto${suffix};${dup};;\nSin;Telefono${suffix};abc;;\n`;
  await login(page);
  await page.goto("/clientes/importar");
  await page
    .getByLabel("Archivo CSV de socios")
    .setInputFiles({ name: "socios.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
  await expect(page.getByText("2 listos para importar")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("1 duplicados omitidos")).toBeVisible();
  await expect(page.getByText("1 con error")).toBeVisible();
  await expect(page.getByText("teléfono inválido")).toBeVisible();
  expect(
    (
      await db.query('SELECT count(*)::int AS n FROM "Customer" WHERE "gymId"=$1 AND "lastName" LIKE $2', [
        gym,
        `Imp${suffix}`,
      ])
    ).rows[0].n,
  ).toBe(1); // vista previa: no guardó nada
  await page.getByRole("button", { name: "Importar 2 socios" }).click();
  await expect(page.getByText("2 importados")).toBeVisible({ timeout: 15000 });
  const saved = (
    await db.query(
      'SELECT "firstName", phone, "communicationConsent", "birthDate"::text AS birth, "qrToken" IS NOT NULL AS has_qr FROM "Customer" WHERE "gymId"=$1 AND "lastName"=$2 ORDER BY "firstName"',
      [gym, `Imp${suffix}`],
    )
  ).rows;
  expect(saved.filter((r) => r.firstName !== "Existente")).toMatchObject([
    { firstName: "Ana", phone: p1, communicationConsent: false, birth: "1990-03-15", has_qr: true },
    { firstName: "Luis", phone: p2, communicationConsent: false, birth: null, has_qr: true },
  ]);
  expect(
    (
      await db.query(
        'SELECT count(*)::int AS n FROM "Membership" WHERE "customerId" IN (SELECT id FROM "Customer" WHERE "gymId"=$1 AND "lastName"=$2)',
        [gym, `Imp${suffix}`],
      )
    ).rows[0].n,
  ).toBe(0);
  expect(
    (
      await db.query('SELECT count(*)::int AS n FROM "AuditLog" WHERE "gymId"=$1 AND action=\'CUSTOMERS_IMPORTED\'', [
        gym,
      ])
    ).rows[0].n,
  ).toBeGreaterThan(0);
  // Repetir el mismo archivo no crea nada: todo queda como duplicado.
  await page.getByRole("button", { name: "Importar otro archivo" }).click();
  await page
    .getByLabel("Archivo CSV de socios")
    .setInputFiles({ name: "socios.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
  await expect(page.getByText("0 listos para importar")).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("button", { name: /^Importar 0 socios/ })).toBeDisabled();
});

test("contacto de emergencia se guarda sin borrarse al editar notas, y las listas se exportan en CSV", async ({
  page,
}) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const id = `emg-${suffix}`;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [
      id,
      gym,
      `MG-EMG${suffix}`.toUpperCase(),
      "Emerge",
      `Cia${suffix}`,
      `5577${String(Date.now()).slice(-4)}`,
      randomUUID().replaceAll("-", ""),
    ],
  );
  await login(page);
  await page.goto(`/clientes/${id}`);
  await page.getByRole("button", { name: "Editar" }).first().click();
  const edit = page.getByRole("dialog", { name: "Editar datos del cliente" });
  await edit.getByLabel("Contacto de emergencia (nombre)").fill("Rosa Madre");
  await edit.getByLabel("Contacto de emergencia (teléfono)").fill("5566-7788");
  // Esperar la redirección del guardado: editar antes enviaría la versión anterior del cliente (bloqueo optimista).
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST" && response.url().includes(`/clientes/${id}`),
  );
  await edit.getByRole("button", { name: "Guardar", exact: true }).click();
  await saved;
  await page.waitForLoadState("networkidle");
  await expect
    .poll(
      async () =>
        (
          await db.query(
            'SELECT "emergencyContactName" AS n, "emergencyContactPhone" AS p FROM "Customer" WHERE id=$1',
            [id],
          )
        ).rows[0],
      { timeout: 15000 },
    )
    .toEqual({ n: "Rosa Madre", p: "55667788" });
  await page.getByRole("button", { name: "Editar notas del cliente" }).click();
  await page.getByLabel("notas del cliente", { exact: true }).fill("Solo una nota");
  await page.getByRole("button", { name: "Guardar notas del cliente" }).click();
  await expect
    .poll(
      async () =>
        (await db.query('SELECT notes, "emergencyContactName" AS n FROM "Customer" WHERE id=$1', [id])).rows[0],
      { timeout: 15000 },
    )
    .toEqual({ notes: "Solo una nota", n: "Rosa Madre" });

  const customers = await page.request.get("/api/export/customers");
  expect(customers.status()).toBe(200);
  expect(customers.headers()["content-type"]).toContain("text/csv");
  const text = await customers.text();
  expect(text).toContain('"Código","Nombre","Teléfono"');
  expect(text).toContain(`MG-EMG${suffix}`.toUpperCase());
  expect(text).toContain("Rosa Madre");
  expect(
    await (await page.request.get(`/api/export/customers?status=active&q=zzz-no-existe-${suffix}`)).text(),
  ).not.toContain(`MG-EMG${suffix}`.toUpperCase());
  expect(await (await page.request.get(`/api/export/customers?status=archived`)).text()).not.toContain(
    `MG-EMG${suffix}`.toUpperCase(),
  );
  for (const kind of ["products", "expenses", "payments"])
    expect((await page.request.get(`/api/export/${kind}`)).status()).toBe(200);
  const book = await page.request.get("/api/export/customers?format=xlsx");
  expect(book.status()).toBe(200);
  expect(book.headers()["content-type"]).toContain("spreadsheetml.sheet");
  expect(book.headers()["content-disposition"]).toMatch(/-socios-\d{4}-\d{2}-\d{2}\.xlsx"/);
  expect((await book.body()).subarray(0, 2).toString()).toBe("PK");
  expect((await page.request.get("/api/export/desconocido")).status()).toBe(400);
  await page.context().clearCookies();
  expect((await page.request.get("/api/export/customers")).status()).toBeGreaterThanOrEqual(401);
});

test("productos: filtros de stock y categoría; el CSV respeta lo filtrado; pagos con filtros", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const ids = [`flo-${suffix}`, `fok-${suffix}`, `fin-${suffix}`];
  await db.query(
    `INSERT INTO "Product" (id,"gymId",sku,name,category,cost,price,stock,"minimumStock","isActive") VALUES ($1::text,$4,$1::text,$1::text,$5,1,2,1,5,true),($2::text,$4,$2::text,$2::text,$5,1,2,50,5,true),($3::text,$4,$3::text,$3::text,$5,1,2,50,5,false)`,
    [...ids, gym, `Cat${suffix}`],
  );
  try {
    await login(page);
    await page.goto(`/inventario?q=-${suffix}`);
    await expect(page.locator("details.card")).toHaveCount(3);
    await page.getByRole("link", { name: "Stock bajo", exact: true }).click();
    await expect(page).toHaveURL(/f=low/);
    await expect(page.locator("details.card")).toHaveCount(1);
    await expect(page.locator("details.card").first()).toContainText(ids[0]);
    await page.goto(`/inventario?q=-${suffix}&f=inactive`);
    await expect(page.locator("details.card")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Inactivos", exact: true })).toHaveAttribute("aria-current", "true");
    const all = await (await page.request.get(`/api/export/products?q=-${suffix}`)).text();
    const low = await (await page.request.get(`/api/export/products?q=-${suffix}&f=low`)).text();
    for (const id of ids) expect(all).toContain(id);
    expect(low).toContain(ids[0]);
    expect(low).not.toContain(ids[1]);
    expect(low).not.toContain(ids[2]);
    await page.goto("/pagos?status=PENDING&method=CASH");
    await expect(page.getByRole("link", { name: "Pendientes", exact: true })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("link", { name: "Efectivo", exact: true })).toHaveAttribute("aria-current", "true");
    expect((await page.request.get("/api/export/payments?status=CONFIRMED&method=TRANSFER&q=zzz")).status()).toBe(200);
  } finally {
    await db.query('DELETE FROM "Product" WHERE id = ANY($1)', [ids]);
  }
});

test("inicio ADMIN muestra la guía de primer uso con pasos reales", async ({ page }) => {
  await login(page);
  const guide = page.getByRole("region", { name: "Guía de primer uso" });
  const counts = (
    await db.query(
      `SELECT (SELECT count(*) FROM "MembershipPlan" WHERE "isActive")::int AS plans, (SELECT count(*) FROM "GymLogo")::int AS logos, (SELECT count(*) FROM "Gym" WHERE whatsapp <> '')::int AS wa, (SELECT count(*) FROM "User" WHERE role = 'STAFF' AND "isActive")::int AS staff`,
    )
  ).rows[0];
  const incomplete = !counts.plans || !counts.logos || !counts.wa || !counts.staff;
  if (incomplete) {
    await expect(guide).toBeVisible();
    await expect(guide.locator("li")).toHaveCount(5);
  } else await expect(guide).toHaveCount(0);
});

test("enviar QR por WhatsApp: mensaje de bienvenida o reingreso al número del cliente, sin enviar nada solo", async ({
  page,
}) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const id = `wsp-${suffix}`,
    noConsent = `wsn-${suffix}`;
  const seed = (cid: string, first: string, consent: boolean, phone: string) =>
    db.query(
      'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,whatsapp,"communicationConsent","qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$6,$7,$8,1,now())',
      [cid, gym, `MG-${cid.toUpperCase()}`, first, "Whatsapp", phone, consent, randomBytes(32).toString("base64url")],
    );
  await seed(id, "Wanda", true, "55123456");
  await seed(noConsent, "Nadia", false, "55123457");
  try {
    await login(page);
    await page.addInitScript(() => {
      (window as unknown as { opened: string[] }).opened = [];
      window.open = (url?: string | URL) => {
        (window as unknown as { opened: string[] }).opened.push(String(url));
        return null;
      };
    });
    await page.goto(`/clientes/${noConsent}`);
    await expect(page.getByText("Para enviarlo hacen falta")).toBeVisible();
    await page.goto(`/clientes/${id}`);
    const box = page.getByRole("region", { name: "Enviar QR por WhatsApp" });
    await expect(box).toContainText("+502 5512 3456");
    await box.getByText("Cambiar mensaje").click();
    await expect(box.getByRole("button", { name: "Bienvenida" })).toHaveAttribute("aria-pressed", "true");
    await expect(box.getByLabel("Mensaje (puedes editarlo)")).toHaveValue(/Wanda, ¡bienvenido\/a a/);
    await box.getByRole("button", { name: "Reingreso" }).click();
    await expect(box.getByLabel("Mensaje (puedes editarlo)")).toHaveValue(/tenerte de vuelta/);
    await expect(box.getByRole("button", { name: "Sí, anotar envío" })).toHaveCount(0);
    await box.getByRole("button", { name: "Enviar por WhatsApp" }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened[0]))
      .toMatch(/^https:\/\/wa\.me\/50255123456\?text=/);
    const prepared = async () =>
      (await db.query('SELECT status, phone, body FROM "AssistedMessage" WHERE "customerId"=$1', [id])).rows;
    await expect.poll(prepared).toMatchObject([{ status: "PREPARED", phone: "50255123456" }]);
    expect((await prepared())[0].body).not.toContain(
      (await db.query('SELECT "qrToken" AS t FROM "Customer" WHERE id=$1', [id])).rows[0].t,
    );
    await box.screenshot({ path: "test-results/qr-whatsapp-share.png" });
    await expect(box.getByRole("status")).toContainText(/Chat abierto con el mensaje/);
    await box.getByRole("button", { name: "Sí, anotar envío" }).click();
    await expect(box.getByText("Envío anotado")).toBeVisible();
    await expect.poll(async () => (await prepared())[0].status).toBe("MANUAL_REPORTED");
    // Tras cobrar, el recibo ofrece enviar el QR al instante.
    const plan = `wsp-plan-${suffix}`,
      pay = `wsp-pay-${suffix}`;
    const admin = (await db.query('SELECT id FROM "User" WHERE "gymId"=$1 AND role=$2 LIMIT 1', [gym, "ADMIN"])).rows[0]
      .id;
    await db.query(
      'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,100,now())',
      [plan, gym, `Plan ${plan}`],
    );
    await db.query(
      `INSERT INTO "Membership" (id,"gymId","customerId","planId","planName","startDate","endDate","appliedPrice",status,"requestKey") VALUES ($1,$2,$3,$1,$4,$5::date,$6::date,100,'ACTIVE',$7)`,
      [plan, gym, id, `Plan ${plan}`, day(0), day(29), randomUUID()],
    );
    await db.query(
      `INSERT INTO "Payment" (id,"gymId","membershipId",amount,method,status,"requestKey","recordedById","decidedById","decidedAt","createdAt") VALUES ($1,$2,$3,100,'CASH','CONFIRMED',$4,$5,$5,now(),now())`,
      [pay, gym, plan, randomUUID(), admin],
    );
    await page.goto(`/pagos/${pay}`);
    await expect(page.getByRole("region", { name: "Enviar QR por WhatsApp" })).toContainText("+502 5512 3456");
    await expect(
      page.getByRole("region", { name: "Enviar QR por WhatsApp" }).getByLabel("Mensaje (puedes editarlo)"),
    ).toHaveValue(/vigente hasta/);
    await page.goto("/clientes");
    await page.getByLabel("Buscar clientes").fill("Wanda");
    await expect(page.getByRole("link", { name: "Enviar QR por WhatsApp a Wanda Whatsapp" })).toBeVisible();
  } finally {
    await db.query('DELETE FROM "Payment" WHERE id=$1', [`wsp-pay-${suffix}`]);
    await db.query('DELETE FROM "Membership" WHERE id=$1', [`wsp-plan-${suffix}`]);
    await db.query('DELETE FROM "MembershipPlan" WHERE id=$1', [`wsp-plan-${suffix}`]);
    await db.query('DELETE FROM "AssistedMessage" WHERE "customerId" = ANY($1)', [[id, noConsent]]);
    await db.query('DELETE FROM "Customer" WHERE id = ANY($1)', [[id, noConsent]]);
  }
});

test("edición en línea: si el registro cambió, muestra un aviso claro y recargar trae la versión actual", async ({
  page,
}) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const id = `cnf-${suffix}`;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [
      id,
      gym,
      `MG-CNF${suffix}`.toUpperCase(),
      "Conflicto",
      `Cia${suffix}`,
      `5599${String(Date.now()).slice(-4)}`,
      randomUUID().replaceAll("-", ""),
    ],
  );
  await login(page);
  await page.goto(`/clientes/${id}`);
  await page.getByRole("button", { name: "Editar notas del cliente" }).click();
  await page.getByLabel("notas del cliente", { exact: true }).fill("Mi nota");
  // Otro guardado cambia la versión mientras el formulario sigue abierto.
  await db.query('UPDATE "Customer" SET notes=$2, version=version+1 WHERE id=$1', [id, "Nota de otra persona"]);
  await page.getByRole("button", { name: "Guardar notas del cliente" }).click();
  const notice = page.getByRole("alert").filter({ hasText: "Este dato cambió mientras lo editabas." });
  await expect(notice).toBeVisible();
  await expect(notice.getByText("Mi nota", { exact: true })).toBeVisible();
  await expect(notice.getByRole("button", { name: "Copiar tu texto" })).toBeVisible();
  expect((await db.query('SELECT notes FROM "Customer" WHERE id=$1', [id])).rows[0].notes).toBe("Nota de otra persona");
  await page.getByRole("button", { name: "Recargar la página" }).click();
  await expect(page.locator(".inline-edit-value").getByText("Nota de otra persona")).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test("formulario completo: si el plan cambió, muestra el aviso de conflicto y recargar trae la versión actual", async ({
  page,
}) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const planId = `cfp-${suffix}`,
    name = `Plan conflicto ${suffix}`;
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,100,now())',
    [planId, gym, name],
  );
  await login(page);
  await page.goto("/planes");
  await page.locator(".plan-card", { hasText: name }).getByRole("button", { name: "Editar plan" }).click();
  const card = page.getByRole("dialog", { name: `Editar ${name}` });
  await card.getByLabel("Nombre del plan").fill(`${name} editado`);
  // Otro guardado cambia la versión mientras el formulario sigue abierto.
  await db.query('UPDATE "MembershipPlan" SET price=150, version=version+1 WHERE id=$1', [planId]);
  await card.getByRole("button", { name: "Guardar plan" }).click();
  const notice = page.getByRole("alert").filter({ hasText: "Este registro cambió mientras lo llenabas." });
  await expect(notice).toBeVisible();
  expect(
    (await db.query('SELECT name, price::text AS price FROM "MembershipPlan" WHERE id=$1', [planId])).rows[0],
  ).toEqual({ name, price: "150.00" });
  await page.getByRole("button", { name: "Recargar la página" }).click();
  await expect(page.locator(".plan-card", { hasText: name }).locator(".plan-price")).toHaveText(/150\.00/);
  await expect(page.getByRole("alert").filter({ hasText: "cambió mientras" })).toHaveCount(0);
});

test("archivar pide confirmación en un diálogo y avisa al guardar", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const id = `arch-${suffix}`;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [
      id,
      gym,
      `MG-ARCH${suffix}`.toUpperCase(),
      "Archivar",
      `Prueba${suffix}`,
      "55557777",
      randomUUID().replaceAll("-", ""),
    ],
  );
  await login(page);
  await page.goto(`/clientes/${id}`);
  await page.getByText("Administración de la ficha").click();
  await page.getByRole("button", { name: "Archivar cliente" }).click();
  const dialog = page.getByRole("dialog", { name: "¿Archivar este socio?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Socio archivado")).toHaveCount(0);
  await page.getByRole("button", { name: "Archivar cliente" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archivar cliente" }).click();
  await expect(page.getByText("Socio archivado")).toBeVisible({ timeout: 10000 });
});

test("planes y ficha: lista compacta con panel de edición que se cierra al guardar", async ({ page }) => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  const name = `Plan panel ${suffix}`;
  const id = `pnl-${suffix}`;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [id, gym, `MG-PNL${suffix}`.toUpperCase(), "Panel", `Ficha${suffix}`, "55558888", randomUUID().replaceAll("-", "")],
  );
  try {
    await login(page);
    await page.goto("/planes");
    await expect(page.getByRole("dialog", { name: "Nuevo plan" })).toBeHidden();
    await page.getByRole("button", { name: "Nuevo plan" }).click();
    const panel = page.getByRole("dialog", { name: "Nuevo plan" });
    await expect(panel).toBeVisible();
    await panel.getByLabel("Nombre del plan").fill(name);
    await panel.getByLabel("Precio en quetzales (ej. 150.00)").fill("99.50");
    await panel.getByRole("button", { name: "Crear plan" }).click();
    await expect(page.getByText("Plan guardado")).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".plan-card", { hasText: name }).locator(".plan-price")).toHaveText(/99\.50/);
    await expect(page.getByRole("dialog", { name: "Nuevo plan" })).toBeHidden();

    await page.goto(`/clientes/${id}`);
    await expect(page.locator(".data-list").getByText("5555 8888")).toBeVisible();
    await expect(page.getByLabel("Primer nombre", { exact: true })).toBeHidden();
    await page.getByRole("button", { name: "Editar" }).first().click();
    await expect(page.getByRole("dialog", { name: "Editar datos del cliente" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Editar datos del cliente" })).toBeHidden();
    await page.getByRole("button", { name: "Solicitud sin cobro" }).click();
    await expect(page.getByRole("dialog", { name: "Solicitar membresía o renovación" })).toBeVisible();
  } finally {
    await db.query('DELETE FROM "MembershipPlan" WHERE "gymId"=$1 AND name=$2', [gym, name]);
  }
});
