import { config } from "dotenv";
import pg from "pg";

config({ quiet: true });

function databaseUrl(): URL {
  const value = process.env.DATABASE_URL;
  if (!value || value.includes("REPLACE_ME")) {
    throw new Error("Configura DATABASE_URL en .env antes de preparar PostgreSQL.");
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("DATABASE_URL no tiene un formato válido.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("DATABASE_URL debe usar PostgreSQL.");
  }
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Este asistente crea bases únicamente en PostgreSQL local.");
  }
  if (decodeURIComponent(url.pathname) !== "/mastergym") {
    throw new Error("Este asistente prepara únicamente la base mastergym.");
  }
  return url;
}

function makeClient(url: URL) {
  return new pg.Client({
    connectionString: url.toString(),
    connectionTimeoutMillis: 5_000,
    query_timeout: 10_000,
    application_name: "mastergym-local-setup",
  });
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
}

async function main() {
  const url = databaseUrl();
  const target = makeClient(url);
  try {
    await target.connect();
    await target.query("SELECT 1");
    console.info("La base mastergym existe y la conexión funciona. No se modificó su contenido.");
    return;
  } catch (error) {
    if (errorCode(error) !== "3D000") throw error;
  } finally {
    await target.end();
  }

  const maintenanceUrl = new URL(url);
  maintenanceUrl.pathname = "/postgres";
  const maintenance = makeClient(maintenanceUrl);
  try {
    await maintenance.connect();
    // Literal fixed identifier: user-controlled names never enter SQL.
    await maintenance.query('CREATE DATABASE "mastergym"');
    console.info("Base mastergym creada. Ejecuta npm.cmd run db:migrate y npm.cmd run db:seed.");
  } catch (error) {
    if (errorCode(error) === "42P04") {
      console.info("La base mastergym ya fue creada por otro proceso. Ejecuta las migraciones.");
      return;
    }
    throw error;
  } finally {
    await maintenance.end();
  }
}

main().catch((error: unknown) => {
  const code = errorCode(error);
  if (code === "28P01" || code === "28000") {
    console.error("PostgreSQL rechazó la autenticación. Revisa el usuario y la contraseña de DATABASE_URL.");
  } else if (code === "42501") {
    console.error(
      "El usuario no puede crear la base. Pide al administrador de PostgreSQL crear mastergym con propietario umg.",
    );
  } else if (code === "ECONNREFUSED" || code === "ENOTFOUND") {
    console.error("No se pudo conectar a PostgreSQL local. Revisa el servicio, host y puerto.");
  } else if (error instanceof Error && /^(Configura|DATABASE_URL|Este asistente)/.test(error.message)) {
    console.error(error.message);
  } else {
    // PostgreSQL errors can include connection details. Never print the original.
    console.error("No se pudo preparar PostgreSQL. Revisa la configuración local y los permisos del usuario.");
  }
  process.exitCode = 1;
});
