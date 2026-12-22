import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Pool } from "pg";

test.skip(
  process.env.ENABLE_LEGACY_MODULES === "true" || !process.env.TEST_DATABASE_URL,
  "Se ejecuta con test:integration -- --simple-ui.",
);

const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
const customerId = `theme-${randomUUID()}`;

// Datos solo en la base temporal, para que tablas y tarjetas no se revisen vacías.
test.beforeAll(async () => {
  const gym = (await db.query('SELECT id FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].id;
  await db.query(
    'INSERT INTO "Customer" (id,"gymId",code,"firstName","lastName",phone,"qrToken","qrVersion","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,1,now())',
    [customerId, gym, `MG-T${customerId.slice(-8).toUpperCase()}`, "Tema", "Visual", "55550000", randomUUID()],
  );
  await db.query(
    'INSERT INTO "MembershipPlan" (id,"gymId",name,"durationDays",price,"updatedAt") VALUES ($1,$2,$3,30,150,now())',
    [customerId, gym, `Plan visual ${customerId.slice(-6)}`],
  );
});
test.afterAll(async () => {
  await db.end();
});

/** Texto visible cuyo contraste con su fondo es menor a 3:1. */
const unreadable = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (value: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = value;
      canvas.fillRect(0, 0, 1, 1);
      const d = canvas.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const blend = (top: number[], base: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + base[i] * (1 - top[3]));
    const light = (c: number[]) => {
      const [r, g, b] = c.map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const found: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
      const text =
        [...element.childNodes]
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent!.trim())
          .join("") || (element.matches("input,select,textarea") ? "campo" : "");
      if (
        !text ||
        element.closest("[disabled],.skip-link,.sidebar-overlay,nextjs-portal,option") ||
        !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      )
        continue;
      const layers: number[][] = [];
      for (let node: Element | null = element; node; node = node.parentElement) {
        const c = rgba(getComputedStyle(node).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      const background = layers
        .reverse()
        .reduce((base, layer) => blend(layer, base), rgba(getComputedStyle(document.body).backgroundColor).slice(0, 3));
      const a = light(blend(rgba(getComputedStyle(element).color), background)),
        b = light(background);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 3)
        found.push(`${element.tagName.toLowerCase()}.${element.className} "${text.slice(0, 30)}" ${ratio.toFixed(2)}`);
    }
    return [...new Set(found)].slice(0, 12);
  });

const routes = {
  ADMIN: [
    "/dashboard",
    "/clientes",
    "/cobranza",
    `/clientes/${customerId}`,
    "/clientes/nuevo",
    "/inventario",
    "/gastos",
    "/empleados",
    "/configuracion",
    "/planes",
    "/membresias",
    "/pagos",
    "/reportes",
    "/caja",
    "/ventas",
    "/acceso",
    "/notificaciones",
    "/mensajes",
    "/mensajes/oficial",
    "/cuenta",
  ],
  STAFF: [
    "/dashboard",
    "/acceso",
    "/ventas",
    "/clientes",
    "/cobranza",
    `/clientes/nuevo?customer=${customerId}`,
    "/caja",
  ],
};

for (const role of ["ADMIN", "STAFF"] as const) {
  test(`${role}: todas las pantallas legibles en claro y oscuro, sin errores ni desbordes`, async ({ page }) => {
    test.setTimeout(240000);
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(`JS ${page.url()}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`console ${page.url()}: ${message.text().slice(0, 200)}`);
    });
    await page.goto("/login");
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await page.getByRole("button", { name: "Cambiar tema claro u oscuro" }).click();
      await expect(page.locator("html")).toHaveJSProperty("dataset.theme", theme === "dark" ? "dark" : undefined);
      await page.evaluate(() =>
        Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))),
      ); // medir tras la transición de tema
      problems.push(...(await unreadable(page)).map((p) => `${theme} /login ${p}`));
      await page.screenshot({ path: path.resolve(`test-results/theme-${theme}-login-${role}.png`) });
    }
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByLabel("Correo electrónico").fill(process.env[`SEED_${role}_EMAIL`]!);
    await page.getByLabel("Contraseña", { exact: true }).fill(process.env[`SEED_${role}_PASSWORD`]!);
    await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => localStorage.setItem("theme", value), theme);
      for (const route of routes[role]) {
        await page.setViewportSize({ width: 1440, height: 1000 });
        expect((await page.goto(route))?.status(), route).toBe(200);
        await expect(page.locator(".skeleton-page, .ui-skeleton-stack"), route).toHaveCount(0); // revisar el contenido, no la pantalla de carga
        await page.locator("details > summary").evaluateAll((list) =>
          list.forEach((s) => {
            (s.parentElement as HTMLDetailsElement).open = true;
          }),
        );
        problems.push(...(await unreadable(page)).map((p) => `${theme} ${route} ${p}`));
        const name = route.split("?")[0].replace(customerId, "detalle").replaceAll("/", "-");
        await page.screenshot({
          path: path.resolve(`test-results/theme-${theme}-${role}${name}.png`),
          fullPage: true,
          animations: "disabled",
        });
        if (route === "/inventario") {
          await page.getByRole("button", { name: "Nuevo producto", exact: true }).click();
          await page.getByLabel("Nombre del producto").fill("Vista previa");
          await page.getByLabel("Costo", { exact: true }).fill("5");
          await page.getByLabel("Precio de venta", { exact: true }).fill("4");
          await page.getByLabel("Stock inicial").fill("-1");
          await page.getByLabel("Stock inicial").blur();
          await expect(page.getByText("Vendes por debajo del costo")).toBeVisible();
          problems.push(...(await unreadable(page)).map((p) => `${theme} drawer ${p}`));
          await page.screenshot({ path: path.resolve(`test-results/theme-${theme}-producto-panel.png`) });
          await page.keyboard.press("Escape");
        }
        if (route === "/clientes") {
          await page.getByRole("button", { name: "Vista de tarjetas" }).click();
          await page.screenshot({ path: path.resolve(`test-results/theme-${theme}-clientes-tarjetas.png`) });
          await page.getByRole("button", { name: "Vista de tabla" }).click();
          await page
            .getByRole("button", { name: /^Ver resumen de/ })
            .first()
            .click();
          problems.push(...(await unreadable(page)).map((p) => `${theme} resumen ${p}`));
          await page.screenshot({ path: path.resolve(`test-results/theme-${theme}-cliente-resumen.png`) });
          await page.keyboard.press("Escape");
          await page.getByRole("button", { name: "Inscribir socio", exact: true }).click();
          await page.getByRole("button", { name: /Solo registrar/ }).click();
          problems.push(...(await unreadable(page)).map((p) => `${theme} alta ${p}`));
          await page.screenshot({ path: path.resolve(`test-results/theme-${theme}-cliente-alta.png`) });
          await page.keyboard.press("Escape");
        }
        await page.setViewportSize({ width: 390, height: 844 });
        if (!(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))) {
          const culprit = await page.evaluate(
            () =>
              `sw=${document.documentElement.scrollWidth} iw=${window.innerWidth} ` +
              [...document.querySelectorAll<HTMLElement>("body *")]
                .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
                .slice(0, 6)
                .map((e) => `${e.tagName.toLowerCase()}.${e.className}(${e.scrollWidth}>${e.clientWidth})`)
                .join(", "),
          );
          problems.push(`${theme} ${route}: desborde horizontal en celular (${culprit})`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
}

test("marca propia oscura (azul marino): el color se aclara en texto, iconos y minigráficas y no pierde contraste", async ({
  page,
}) => {
  const original = (await db.query('SELECT "primaryColor" AS c FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].c;
  await db.query('UPDATE "Gym" SET "primaryColor"=$1 WHERE slug=$2', ["#1E3A8A", "master-gym"]);
  try {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
    await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    for (const route of ["/configuracion", "/clientes", "/dashboard"]) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveJSProperty("dataset.theme", "dark");
      await expect(page.locator(".skeleton-page, .ui-skeleton-stack"), route).toHaveCount(0);
      expect(await unreadable(page), route).toEqual([]);
    }
    // Inicio: las minigráficas usan el color de la marca; como gráfico necesitan al menos 3:1 contra su tarjeta.
    const strokes = await page.locator(".home-cards .sparkline").evaluateAll((list) => {
      const canvas = document.createElement("canvas").getContext("2d")!;
      const rgb = (value: string) => {
        canvas.fillStyle = value;
        canvas.fillRect(0, 0, 1, 1);
        return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const lum = (c: number[]) => {
        const [r, g, b] = c.map((v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return list.map((el) => {
        let node: Element | null = el,
          bg = "rgba(0, 0, 0, 0)";
        while (node && (bg = getComputedStyle(node).backgroundColor).endsWith(", 0)")) node = node.parentElement;
        const a = lum(rgb(getComputedStyle(el).color)),
          b = lum(rgb(bg));
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
    });
    for (const ratio of strokes) expect(ratio, "contraste de la minigráfica").toBeGreaterThanOrEqual(3);
    await page.goto("/configuracion");
    await page.screenshot({ path: path.resolve("test-results/theme-dark-marca-propia.png") });
  } finally {
    await db.query('UPDATE "Gym" SET "primaryColor"=$1 WHERE slug=$2', [original, "master-gym"]);
    await page.evaluate(() => localStorage.clear());
  }
});

test("marca blanca o clara: nada queda invisible al seleccionar o pasar el cursor, en claro y oscuro", async ({
  page,
}) => {
  test.setTimeout(240000);
  const original = (await db.query('SELECT "primaryColor" AS c FROM "Gym" WHERE slug=$1', ["master-gym"])).rows[0].c;
  const settle = () =>
    page.evaluate(() =>
      Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))),
    );
  const problems: string[] = [];
  try {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill(process.env.SEED_ADMIN_EMAIL!);
    await page.getByLabel("Contraseña", { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: /^(Iniciar sesión|Ingresar|Entrar)$/ }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
    for (const [name, color] of [
      ["blanca", "#FFFFFF"],
      ["amarilla", "#FFFF00"],
      ["sin-marca", null],
    ] as const) {
      await db.query('UPDATE "Gym" SET "primaryColor"=$1 WHERE slug=$2', [color, "master-gym"]);
      for (const theme of ["light", "dark"]) {
        await page.evaluate((value) => localStorage.setItem("theme", value), theme);
        for (const route of ["/clientes", "/dashboard", "/cobranza", "/inventario", "/ventas", "/configuracion"]) {
          await page.goto(route);
          await expect(page.locator(".skeleton-page, .ui-skeleton-stack"), route).toHaveCount(0);
          await settle();
          const check = async (state: string) =>
            problems.push(...(await unreadable(page)).map((p) => `${name} ${theme} ${route} ${state} ${p}`));
          await check("reposo");
          // Un objetivo de cada tipo: filas, enlaces, filtros, botones y menú.
          for (const selector of [
            ".data-table tbody tr:visible a",
            ".data-table tbody tr:visible td",
            ".chip",
            ".button-primary",
            ".button-outline",
            ".sidebar a.nav-item-active",
            ".sidebar a.nav-item:not(.nav-item-active)",
            ".record-link",
          ]) {
            const target = page.locator(selector).filter({ visible: true }).first();
            if (!(await target.count())) continue;
            await target.hover();
            await settle();
            await check(`cursor en ${selector}`);
          }
          if (route === "/clientes") {
            await page.locator(".data-table tbody tr:visible a").first().hover();
            await settle();
            await page.screenshot({ path: path.resolve(`test-results/marca-${name}-${theme}-clientes.png`) });
          }
        }
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  } finally {
    await db.query('UPDATE "Gym" SET "primaryColor"=$1 WHERE slug=$2', [original, "master-gym"]);
    await page.evaluate(() => localStorage.clear());
  }
});
