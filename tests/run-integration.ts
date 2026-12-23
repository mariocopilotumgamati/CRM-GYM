/** Runs only against a new, disposable PostgreSQL cluster, never against .env. */
import { spawn, type ChildProcess } from "node:child_process";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { Client } from "pg";
import { backupDatabase, restoreNewDatabase } from "../scripts/backup-database";
import { secureBackup, restoreSecure } from "../scripts/secure-backup";

const root = process.cwd();
const resultsDir = path.resolve(root, "test-results");
mkdirSync(resultsDir, { recursive: true });
const temporaryDir = mkdtempSync(path.join(resultsDir, "postgres-"));
const clusterDir = path.join(temporaryDir, "data");
const passwordFile = path.join(temporaryDir, "password.txt");
const pgBin = process.env.PG_BIN ?? "C:\\Program Files\\PostgreSQL\\19\\bin";
const executable = (name: string) => path.join(pgBin, `${name}${process.platform === "win32" ? ".exe" : ""}`);
const secret = randomBytes(32).toString("hex");
const userPassword = randomBytes(32).toString("hex");
const reseedPassword = randomBytes(32).toString("hex");
let clusterStarted = false;
let server: ChildProcess | undefined;

function sanitized(output: string) {
  return output
    .replaceAll(secret, "[redacted]")
    .replaceAll(userPassword, "[redacted]")
    .replaceAll(reseedPassword, "[redacted]");
}

async function freePort() {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => resolve());
  });
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("No se pudo reservar un puerto.");
  await new Promise<void>((resolve, reject) => listener.close((error) => (error ? reject(error) : resolve())));
  return address.port;
}

async function run(command: string, args: string[], env: NodeJS.ProcessEnv) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout?.on("data", (data: Buffer) => process.stdout.write(sanitized(data.toString())));
    child.stderr?.on("data", (data: Buffer) => process.stderr.write(sanitized(data.toString())));
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${path.basename(command)} terminó con código ${code}.`)),
    );
  });
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  const ownedServer = server;
  await new Promise<void>((resolve) => {
    ownedServer.once("exit", () => resolve());
    ownedServer.kill();
    setTimeout(resolve, 5_000).unref();
  });
}

async function verifyCashBackup(databaseUrl: string, env: NodeJS.ProcessEnv) {
  await run(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "--test",
      "tests/cash-migration.integration.ts",
      "tests/cash-movements.integration.ts",
    ],
    env,
  );
  const backup = await backupDatabase(databaseUrl, temporaryDir);
  const target = "mastergym_restore_test";
  await restoreNewDatabase(databaseUrl, backup, target);
  await assert.rejects(restoreNewDatabase(databaseUrl, backup, target), {
    message: "El destino ya existe; no se sobrescribe.",
  });
  const original = new Client({ connectionString: databaseUrl });
  const restored = new Client({ connectionString: databaseUrl.replace(/mastergym_test$/, target) });
  const tables = [
    "Gym",
    "User",
    "Customer",
    "Membership",
    "Attendance",
    "Payment",
    "PaymentEvidence",
    "Product",
    "Sale",
    "SaleItem",
    "SalePayment",
    "InventoryMovement",
    "CashShift",
    "CashMovement",
    "AssistedMessage",
    "AuditLog",
    "Compensation",
    "CompensationItem",
    "CashClosingCorrection",
    "MembershipStateEvent",
    "CustomerPhoto",
    "RecoveryCode",
    "Passkey",
    "OfficialMessage",
    "WhatsAppReceipt",
    "ProductImage",
  ];
  try {
    await original.connect();
    await restored.connect();
    for (const table of tables) {
      const sql = `SELECT count(*)::text AS count, md5(COALESCE(string_agg(row_to_json(t)::text, '|' ORDER BY id),'')) AS content FROM "${table}" t`;
      const a = await original.query(sql),
        b = await restored.query(sql);
      assert.deepEqual(a.rows, b.rows, `La restauración difiere en ${table}.`);
      if (table === "CashMovement")
        assert.notEqual(a.rows[0].count, "0", "Faltan movimientos en la prueba de respaldo.");
    }
    assert.equal(
      (await restored.query('SELECT count(*)::int AS count FROM "Session"')).rows[0].count,
      0,
      "La restauración conservó sesiones.",
    );
  } finally {
    await Promise.all([original.end(), restored.end()]);
  }
  // Modo nube (solo el esquema public): debe restaurarse en una base nueva vacía con los mismos datos.
  const publicOnly = await backupDatabase(databaseUrl, temporaryDir, { cloud: true });
  await restoreNewDatabase(databaseUrl, publicOnly, "mastergym_restore_public");
  const restoredPublic = new Client({
    connectionString: databaseUrl.replace(/mastergym_test$/, "mastergym_restore_public"),
  });
  const source = new Client({ connectionString: databaseUrl });
  await Promise.all([restoredPublic.connect(), source.connect()]);
  try {
    for (const table of tables) {
      const sql = `SELECT count(*)::int AS count FROM "${table}"`;
      assert.deepEqual((await restoredPublic.query(sql)).rows, (await source.query(sql)).rows, table);
    }
  } finally {
    await Promise.all([restoredPublic.end(), source.end()]);
  }
  console.log("PASS: respaldo del esquema public restaurado en base nueva.");
  console.log(
    `PASS: respaldo/restauración compara ${tables.length} tablas, incluido CashMovement no vacío; destino nuevo sin sesiones y sobrescritura rechazada.`,
  );
  const uploads = path.join(temporaryDir, "uploads-fixture");
  mkdirSync(uploads);
  writeFileSync(path.join(uploads, "fixture.txt"), "isolated external attachment");
  const encryptionKey = randomBytes(32);
  const bundle = await secureBackup(
    databaseUrl,
    path.join(temporaryDir, "encrypted"),
    path.join(temporaryDir, "second-copy"),
    encryptionKey,
    uploads,
  );
  await restoreSecure(
    databaseUrl,
    bundle,
    "mastergym_restore_secure",
    encryptionKey,
    path.join(temporaryDir, "restored-files"),
  );
  assert.equal(
    readFileSync(path.join(temporaryDir, "restored-files/mastergym_restore_secure/uploads/fixture.txt"), "utf8"),
    "isolated external attachment",
  );
  const secureCheck = new Client({
    connectionString: databaseUrl.replace(/mastergym_test$/, "mastergym_restore_secure"),
  });
  await secureCheck.connect();
  const secureSource = new Client({ connectionString: databaseUrl });
  await secureSource.connect();
  try {
    assert.equal((await secureCheck.query('SELECT count(*)::int AS count FROM "Session"')).rows[0].count, 0);
    assert.equal((await secureCheck.query('SELECT count(*)::int AS count FROM "PasskeyChallenge"')).rows[0].count, 0);
    for (const table of tables) {
      const sql = `SELECT count(*)::text AS count,md5(COALESCE(string_agg(row_to_json(t)::text,'|' ORDER BY id),'')) AS content FROM "${table}" t`;
      assert.deepEqual(
        (await secureCheck.query(sql)).rows,
        (await secureSource.query(sql)).rows,
        `Restauración cifrada difiere en ${table}`,
      );
    }
  } finally {
    await secureCheck.end();
    await secureSource.end();
  }
  await assert.rejects(
    restoreSecure(
      databaseUrl,
      bundle,
      "mastergym_restore_secure",
      encryptionKey,
      path.join(temporaryDir, "restored-files"),
    ),
  );
  console.log(
    "PASS: respaldo AES-256-GCM, segunda copia, restauración nueva y archivo externo; sin sesiones/desafíos y sobrescritura rechazada.",
  );
  return tables.length;
}

async function verify() {
  const barcodeOnly = process.argv.includes("--barcode-only");
  const barcodeBrowser = process.argv.includes("--barcode-browser");
  const brandOnly = process.argv.includes("--brand-only");
  const tenantOnly = process.argv.includes("--tenant-only");
  const careOnly = process.argv.includes("--care-only");
  const portalOnly = process.argv.includes("--portal-only");
  const qrWhatsappBrowser = process.argv.includes("--qr-whatsapp-browser");
  const qrWhatsappOnly = process.argv.includes("--qr-whatsapp-only") || qrWhatsappBrowser;
  const whatsappOnly = process.argv.includes("--whatsapp-only");
  const securityOnly = process.argv.includes("--security-only");
  const reportsOnly = process.argv.includes("--reports-only");
  const expensesBrowser = process.argv.includes("--expenses-browser");
  const expensesOnly = process.argv.includes("--expenses-only") || expensesBrowser;
  const promotionsOnly = process.argv.includes("--promotions-only");
  const closingsOnly = process.argv.includes("--closings-only");
  const refundsOnly = process.argv.includes("--refunds-only");
  const salesOnly = process.argv.includes("--sales-only");
  const cashOnly = process.argv.includes("--cash-only");
  if (!existsSync(executable("initdb")))
    throw new Error("Configura PG_BIN con la carpeta bin de PostgreSQL para ejecutar la prueba aislada.");
  if (
    !barcodeOnly &&
    !brandOnly &&
    !tenantOnly &&
    !careOnly &&
    !portalOnly &&
    !whatsappOnly &&
    !qrWhatsappOnly &&
    !reportsOnly &&
    !promotionsOnly &&
    !expensesOnly &&
    !cashOnly &&
    !salesOnly &&
    !refundsOnly &&
    !closingsOnly &&
    !existsSync(path.join(root, ".next", "BUILD_ID"))
  )
    throw new Error("Ejecuta npm run build antes de test:integration.");
  const pgPort = await freePort();
  const appPort = await freePort();
  const databaseUrl = `postgresql://mastergym_test:${secret}@127.0.0.1:${pgPort}/mastergym_test`;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    TEST_DATABASE_URL: databaseUrl,
    APP_URL: `http://localhost:${appPort}`,
    E2E_BASE_URL: `http://localhost:${appPort}`,
    GYM_SLUG: "master-gym",
    GYM_NAME: "MASTER GYM",
    SEED_ADMIN_EMAIL: "admin@mastergym.local",
    SEED_ADMIN_PASSWORD: userPassword,
    SEED_STAFF_EMAIL: "recepcion@mastergym.local",
    SEED_STAFF_PASSWORD: userPassword,
    NEXT_TELEMETRY_DISABLED: "1",
    // Las suites históricas cubren módulos ocultos; --simple-ui verifica el valor por defecto.
    ENABLE_LEGACY_MODULES: process.argv.includes("--simple-ui") ? "false" : "true",
  };
  writeFileSync(passwordFile, secret, { mode: 0o600 });
  await run(
    executable("initdb"),
    [
      "-D",
      clusterDir,
      "-U",
      "mastergym_test",
      "--pwfile",
      passwordFile,
      "-A",
      "scram-sha-256",
      "--encoding=UTF8",
      "--locale=C",
    ],
    env,
  );
  rmSync(passwordFile);
  const startCluster = () =>
    run(
      executable("pg_ctl"),
      [
        "-D",
        clusterDir,
        "-l",
        path.join(temporaryDir, "postgres.log"),
        "-o",
        `-h 127.0.0.1 -p ${pgPort}`,
        "-w",
        "start",
      ],
      env,
    );
  await startCluster();
  clusterStarted = true;
  const maintenance = new Client({ connectionString: databaseUrl.replace(/mastergym_test$/, "postgres") });
  await maintenance.connect();
  try {
    await maintenance.query('CREATE DATABASE "mastergym_test"');
  } finally {
    await maintenance.end();
  }
  console.log("Aplicando migraciones en la base temporal...");
  await run(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], env);
  if (process.argv.includes("--simple-ui")) {
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/home-overview.integration.ts"],
      env,
    );
    await run(process.execPath, ["--import", "tsx", "prisma/seed.ts"], env);
    server = spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)],
      { cwd: root, env, windowsHide: true, stdio: "ignore" },
    );
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        ready = (await fetch(`${env.APP_URL}/api/health`)).ok;
      } catch {
        /* Wait for isolated server. */
      }
      if (ready || server.exitCode !== null) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!ready) throw new Error("No inició el servidor aislado de la interfaz simple.");
    await run(
      process.execPath,
      [
        "node_modules/@playwright/test/cli.js",
        "test",
        ...(process.argv.includes("--shots-only")
          ? ["tests/e2e/zz-mobile-check.spec.ts"]
          : [
              "tests/e2e/simple-ui.spec.ts",
              "tests/e2e/theme.spec.ts",
              "tests/e2e/identity.spec.ts",
              "tests/e2e/public-page.spec.ts",
              "tests/e2e/shell-a11y.spec.ts",
              "tests/e2e/a11y-audit.spec.ts",
              "tests/e2e/axe.spec.ts",
              "tests/e2e/customers-ui.spec.ts",
              "tests/e2e/mobile.spec.ts",
              "tests/e2e/command-palette.spec.ts",
              "tests/e2e/directory-board.spec.ts",
              "tests/e2e/signin.spec.ts",
              "tests/e2e/access-live.spec.ts",
              "tests/e2e/mobile-tables.spec.ts",
              "tests/e2e/zz-mobile-check.spec.ts",
            ]),
      ],
      env,
    );
    return;
  }
  if (qrWhatsappOnly) {
    await run(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "--test",
        "tests/official-messages.integration.ts",
        "tests/whatsapp-qr.integration.ts",
      ],
      env,
    );
    if (qrWhatsappBrowser) {
      env.WHATSAPP_SEND_ENABLED = "false";
      env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED = "false";
      env.WHATSAPP_CONFIG_JSON = JSON.stringify({
        "qr-browser-test": {
          phoneId: "123",
          token: randomBytes(32).toString("hex"),
          version: "v26.0",
          templates: [{ name: "welcome_qr", language: "es", parameters: 1, header: "IMAGE" }],
          qrWelcome: { template: "welcome_qr", language: "es" },
        },
      });
      server = spawn(
        process.execPath,
        ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)],
        { cwd: root, env, windowsHide: true, stdio: "ignore" },
      );
      let ready = false;
      for (let i = 0; i < 60; i++) {
        try {
          ready = (await fetch(`${env.APP_URL}/api/health`)).ok;
        } catch {
          /* Wait for isolated server. */
        }
        if (ready || server.exitCode !== null) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (!ready) throw new Error("No inició el servidor aislado de QR WhatsApp.");
      await run(
        process.execPath,
        ["node_modules/@playwright/test/cli.js", "test", "tests/e2e/whatsapp-qr.spec.ts"],
        env,
      );
    }
    return;
  }
  if (expensesOnly) {
    await run(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "--test",
        "tests/expenses.integration.ts",
        "tests/reports.integration.ts",
        "tests/cash-movements.integration.ts",
      ],
      env,
    );
    if (expensesBrowser) {
      server = spawn(
        process.execPath,
        ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)],
        { cwd: root, env, windowsHide: true, stdio: "ignore" },
      );
      let ready = false;
      for (let i = 0; i < 60; i++) {
        try {
          ready = (await fetch(`${env.APP_URL}/api/health`)).ok;
        } catch {
          /* Wait for isolated app. */
        }
        if (ready || server.exitCode !== null) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (!ready) throw new Error("No inició el servidor aislado de gastos.");
      await run(process.execPath, ["node_modules/@playwright/test/cli.js", "test", "tests/e2e/expenses.spec.ts"], env);
    }
    return;
  }
  if (promotionsOnly) {
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/promotions.integration.ts"],
      env,
    );
    return;
  }
  if (
    !barcodeOnly &&
    !brandOnly &&
    !tenantOnly &&
    !careOnly &&
    !portalOnly &&
    !whatsappOnly &&
    !reportsOnly &&
    !cashOnly &&
    !salesOnly &&
    !refundsOnly &&
    !closingsOnly
  ) {
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/expenses.integration.ts"],
      env,
    );
  }
  await run(
    process.execPath,
    ["--conditions=react-server", "--import", "tsx", "--test", "tests/product-barcode.integration.ts"],
    env,
  );
  if (barcodeOnly || barcodeBrowser)
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/sale-transfers.integration.ts"],
      env,
    );
  if (barcodeOnly) return;
  if (!barcodeBrowser)
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/gym-brand.integration.ts"],
      env,
    );
  if (brandOnly) return;
  if (process.argv.includes("--brand-browser") || barcodeBrowser) {
    server = spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)],
      { cwd: root, env, windowsHide: true, stdio: "ignore" },
    );
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        ready = (await fetch(`${env.APP_URL}/api/health`)).ok;
      } catch {
        /* Wait for the isolated server. */
      }
      if (ready || server.exitCode !== null) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!ready) throw new Error("No inició el servidor aislado de marca.");
    await run(
      process.execPath,
      [
        "node_modules/@playwright/test/cli.js",
        "test",
        barcodeBrowser ? "tests/e2e/product-barcode.spec.ts" : "tests/e2e/gym-brand.spec.ts",
      ],
      env,
    );
    return;
  }
  await run(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "--test",
      "tests/tenant-isolation.integration.ts",
      "tests/rls.integration.ts",
    ],
    env,
  );
  if (tenantOnly) {
    await run(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "--test",
        "tests/integration.test.ts",
        "tests/sale-transfers.integration.ts",
      ],
      env,
    );
    return;
  }
  if (portalOnly) {
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/member-portal.integration.ts"],
      env,
    );
    return;
  }
  if (whatsappOnly) {
    await run(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "--test",
        "tests/official-messages.integration.ts",
        "tests/whatsapp-qr.integration.ts",
      ],
      env,
    );
    return;
  }
  await run(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "--test",
      "tests/customer-care.integration.ts",
      "tests/customer-directory.integration.ts",
      "tests/concurrency.integration.ts",
    ],
    env,
  );
  if (careOnly) return;
  await run(
    process.execPath,
    ["--conditions=react-server", "--import", "tsx", "--test", "tests/account-security.integration.ts"],
    env,
  );
  await run(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "--test",
      "tests/passkeys.integration.ts",
      "tests/official-messages.integration.ts",
      "tests/licensing.integration.ts",
    ],
    env,
  );
  if (securityOnly) return;
  await run(
    process.execPath,
    ["--conditions=react-server", "--import", "tsx", "--test", "tests/reports.integration.ts"],
    env,
  );
  if (reportsOnly) return;
  await run(
    process.execPath,
    ["--conditions=react-server", "--import", "tsx", "--test", "tests/sale-transfers.integration.ts"],
    env,
  );
  if (salesOnly) return;
  if (!cashOnly)
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/compensations.integration.ts"],
      env,
    );
  if (refundsOnly) return;
  if (!cashOnly)
    await run(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", "--test", "tests/cash-corrections.integration.ts"],
      env,
    );
  if (closingsOnly) return;
  if (cashOnly) {
    const tableCount = await verifyCashBackup(databaseUrl, env);
    writeFileSync(
      path.join(resultsDir, "cash-integration-summary.txt"),
      `PASS: migraciones, caja y contenido de ${tableCount} tablas tras respaldo/restauración en base nueva. Sin seed ni navegador.\n`,
      "utf8",
    );
    return;
  }
  await run(process.execPath, ["--import", "tsx", "prisma/seed.ts"], env);
  // Reseeding must be idempotent and leave credentials and roles untouched.
  await run(process.execPath, ["--import", "tsx", "prisma/seed.ts"], {
    ...env,
    SEED_ADMIN_PASSWORD: reseedPassword,
    SEED_STAFF_PASSWORD: reseedPassword,
  });
  await run(
    process.execPath,
    ["--conditions=react-server", "--import", "tsx", "--test", "tests/integration.test.ts"],
    env,
  );
  await run(
    process.execPath,
    ["--conditions=react-server", "--import", "tsx", "--test", "tests/employees.integration.ts"],
    env,
  );
  await run(executable("pg_ctl"), ["-D", clusterDir, "-m", "fast", "-w", "stop"], env);
  clusterStarted = false;
  await startCluster();
  clusterStarted = true;
  const check = new Client({ connectionString: databaseUrl });
  await check.connect();
  try {
    const result = await check.query<{ count: string }>(
      'SELECT count(*) FROM "User" u JOIN "Gym" g ON g.id = u."gymId" WHERE g.slug = $1',
      ["master-gym"],
    );
    if (result.rows[0]?.count !== "2") throw new Error("Los usuarios no persistieron después de reiniciar PostgreSQL.");
  } finally {
    await check.end();
  }
  console.log("PASS: usuarios persistentes después de reiniciar PostgreSQL.");
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)],
    { cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let serverOutput = "";
  server.stdout?.on("data", (data: Buffer) => {
    serverOutput += sanitized(data.toString());
  });
  server.stderr?.on("data", (data: Buffer) => {
    serverOutput += sanitized(data.toString());
  });
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) break;
    try {
      ready = (await fetch(`${env.APP_URL}/api/health`)).ok;
    } catch {
      /* Wait for the owned server. */
    }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error(`No inició el servidor de pruebas. ${serverOutput}`);
  try {
    await run(
      process.execPath,
      [
        "node_modules/@playwright/test/cli.js",
        "test",
        ...(process.env.E2E_GREP ? ["--grep", process.env.E2E_GREP] : []),
      ],
      env,
    );
  } catch (error) {
    process.stderr.write(serverOutput);
    throw error;
  }
  await verifyCashBackup(databaseUrl, env);
  writeFileSync(
    path.join(resultsDir, "integration-summary.txt"),
    "PASS: migration, idempotent seed, database integration, PostgreSQL restart persistence and browser E2E.\n",
    "utf8",
  );
}

try {
  await verify();
} catch (error) {
  console.error(sanitized(error instanceof Error ? error.message : "Falló la verificación integrada."));
  process.exitCode = 1;
} finally {
  await stopServer();
  if (clusterStarted) {
    try {
      await run(executable("pg_ctl"), ["-D", clusterDir, "-m", "fast", "-w", "stop"], process.env);
    } catch {
      console.error("No se pudo detener el clúster temporal; se conservará su carpeta para revisión.");
    }
  }
  // Only remove the exact freshly created workspace directory once PostgreSQL is stopped.
  const resolved = path.resolve(temporaryDir);
  const pidFile = path.join(clusterDir, "postmaster.pid");
  if (resolved.startsWith(`${resultsDir}${path.sep}`) && !existsSync(pidFile)) {
    rmSync(resolved, { recursive: true, force: true });
  } else if (existsSync(pidFile)) {
    console.error(`Clúster temporal conservado; PID ${readFileSync(pidFile, "utf8").split(/\r?\n/)[0]}.`);
  }
}
