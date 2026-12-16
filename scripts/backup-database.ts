import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "pg";

/** `cloud` solo se usa para leer (pg_dump): restaurar y crear bases sigue limitado a este equipo. */
export type BackupOptions = { cloud?: boolean };

export function connection(url: string, { cloud = false }: BackupOptions = {}) {
  const u = new URL(url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (!["postgres:", "postgresql:"].includes(u.protocol) || (!cloud && !local))
    throw new Error("La herramienta de respaldos locales requiere PostgreSQL en localhost.");
  if (cloud && u.port === "6543")
    throw new Error("Para respaldar usa el pooler en modo sesión (5432), no el de transacciones (6543).");
  const database = decodeURIComponent(u.pathname.slice(1));
  if (!/^[a-zA-Z0-9_]+$/.test(database)) throw new Error("Nombre de base inválido.");
  return { u, database };
}
async function digest(file: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
/** Fuera de este equipo la conexión va cifrada; con el certificado raíz además se verifica el servidor. */
export function sslEnvironment(url: string, rootCertificate = process.env.BACKUP_SSL_ROOT_CERT) {
  if (["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) return {};
  return rootCertificate ? { PGSSLMODE: "verify-full", PGSSLROOTCERT: rootCertificate } : { PGSSLMODE: "require" };
}
function pgTool(tool: string, args: string[], url: string, database?: string, options?: BackupOptions) {
  const c = connection(url, options);
  const executable = path.join(
    process.env.PG_BIN ?? "C:\\Program Files\\PostgreSQL\\19\\bin",
    tool + (process.platform === "win32" ? ".exe" : ""),
  );
  return new Promise<void>((resolve, reject) => {
    const child = spawn(executable, args, {
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...process.env,
        PGHOST: c.u.hostname.replace(/^\[|\]$/g, ""),
        PGPORT: c.u.port || "5432",
        PGUSER: decodeURIComponent(c.u.username),
        PGPASSWORD: decodeURIComponent(c.u.password),
        PGDATABASE: database ?? c.database,
        PGCONNECT_TIMEOUT: "10",
        ...sslEnvironment(url),
      },
    });
    child.on("error", () => reject(new Error(`No se pudo iniciar ${tool}. Revisa PG_BIN.`)));
    child.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(
            new Error(
              `${tool} no se completó. Revisa conexión, permisos, espacio y versión PostgreSQL; no se muestran credenciales.`,
            ),
          ),
    );
  });
}
export async function backupDatabase(url: string, directory = path.resolve("backups"), options: BackupOptions = {}) {
  connection(url, options);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.resolve(
    directory,
    `mastergym-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.dump`,
  );
  const partial = file + ".partial";
  try {
    await pgTool(
      "pg_dump",
      [
        "--format=custom",
        "--no-owner",
        "--no-privileges",
        '--exclude-table-data=public."Session"',
        '--exclude-table-data=public."LoginAttempt"',
        '--exclude-table-data=public."PasskeyChallenge"',
        // En la nube solo el esquema de la aplicación: los demás (auth, storage…) son del proveedor.
        ...(options.cloud ? ["--schema=public"] : []),
        `--file=${partial}`,
      ],
      url,
      undefined,
      options,
    );
    const sha256 = await digest(partial);
    await rename(partial, file);
    await writeFile(
      file + ".json",
      JSON.stringify(
        {
          format: 1,
          createdAt: new Date().toISOString(),
          sha256,
          excludedData: ["Session", "LoginAttempt", "PasskeyChallenge"],
          ...(options.cloud ? { schema: "public" } : {}),
        },
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    );
    return file;
  } catch (e) {
    await rm(partial, { force: true });
    throw e;
  }
}
export async function restoreNewDatabase(url: string, file: string, target: string) {
  const { u, database } = connection(url);
  if (!/^mastergym_restore_[a-z0-9_]{1,40}$/.test(target) || target === database)
    throw new Error("Destino requerido: mastergym_restore_nombre. Solo se crean bases nuevas.");
  const manifest = JSON.parse(await readFile(file + ".json", "utf8"));
  if (manifest.format !== 1 || manifest.sha256 !== (await digest(file)))
    throw new Error("El respaldo no coincide con su manifiesto SHA-256.");
  u.pathname = "/postgres";
  const admin = new Client({ connectionString: u.toString() });
  try {
    await admin.connect();
    if ((await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [target])).rowCount)
      throw new Error("El destino ya existe; no se sobrescribe.");
    await admin.query(`CREATE DATABASE "${target}" TEMPLATE template0`);
  } finally {
    await admin.end();
  }
  try {
    // Un respaldo de solo `public` incluye su CREATE SCHEMA: se quita el vacío de la base recién creada.
    if (manifest.schema === "public") {
      u.pathname = `/${target}`;
      const created = new Client({ connectionString: u.toString() });
      await created.connect();
      try {
        await created.query("DROP SCHEMA public");
      } finally {
        await created.end();
      }
    }
    await pgTool(
      "pg_restore",
      [
        "--exit-on-error",
        "--single-transaction",
        "--no-owner",
        "--no-privileges",
        `--dbname=${target}`,
        path.resolve(file),
      ],
      url,
      target,
    );
  } catch {
    throw new Error(
      "No se completó la restauración. Se conserva el destino nuevo para revisar; la base original no cambió.",
    );
  }
  return target;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    await import("dotenv/config");
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Configura DATABASE_URL en .env.");
    const [mode, file, target] = process.argv.slice(2);
    if (mode === "backup") console.log(`Respaldo creado: ${await backupDatabase(url)}`);
    else if (mode === "restore" && file && target)
      console.log(
        `Restauración completada en ${await restoreNewDatabase(url, file, target)}. La aplicación conserva su conexión original.`,
      );
    else throw new Error("Usa db:backup o db:restore -- archivo.dump mastergym_restore_nombre.");
  } catch {
    console.error(
      "Operación no completada. Revisa .env, PG_BIN, archivo/manifiesto, espacio y que el destino de restauración sea nuevo. No se muestran detalles de conexión.",
    );
    process.exitCode = 1;
  }
}
