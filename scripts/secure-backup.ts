import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile, appendFile, stat, readdir, rm, cp, lstat, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { backupDatabase, restoreNewDatabase, type BackupOptions } from "./backup-database";

export async function encryptFile(source: string, target: string, key: Buffer) {
  if (key.length !== 32) throw Error("Clave de respaldo inválida.");
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  await writeFile(target, Buffer.concat([Buffer.from("MGEB1"), iv]), { flag: "wx", mode: 0o600 });
  await pipeline(createReadStream(source), cipher, createWriteStream(target, { flags: "a" }));
  await appendFile(target, cipher.getAuthTag());
}
export async function decryptFile(source: string, target: string, key: Buffer) {
  const size = (await stat(source)).size;
  if (size < 33 || key.length !== 32) throw Error("Respaldo inválido.");
  const { open } = await import("node:fs/promises");
  const handle = await open(source, "r");
  const header = Buffer.alloc(17),
    tag = Buffer.alloc(16);
  try {
    await handle.read(header, 0, 17, 0);
    await handle.read(tag, 0, 16, size - 16);
  } finally {
    await handle.close();
  }
  if (header.subarray(0, 5).toString() !== "MGEB1") throw Error("Formato inválido.");
  const decipher = createDecipheriv("aes-256-gcm", key, header.subarray(5));
  decipher.setAuthTag(tag);
  try {
    await pipeline(
      createReadStream(source, { start: 17, end: size - 17 }),
      decipher,
      createWriteStream(target, { flags: "wx", mode: 0o600 }),
    );
  } catch {
    await rm(target, { force: true });
    throw Error("No se pudo autenticar el respaldo.");
  }
}
async function digest(file: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
async function walk(root: string, relative = ""): Promise<string[]> {
  const full = path.join(root, relative);
  const entries = await readdir(full, { withFileTypes: true });
  let result: string[] = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink()) throw Error("No se respaldan enlaces simbólicos.");
    const name = path.join(relative, entry.name);
    if (entry.isDirectory()) result = result.concat(await walk(root, name));
    else if (entry.isFile()) result.push(name);
  }
  return result;
}
function within(root: string, target: string) {
  const base = path.resolve(root),
    resolved = path.resolve(target);
  if (!resolved.startsWith(base + path.sep)) throw Error("Ruta fuera del directorio autorizado.");
  return resolved;
}
export async function secureBackup(
  url: string,
  root: string,
  second: string,
  key: Buffer,
  uploads = path.resolve("uploads"),
  options: BackupOptions = {},
) {
  const base = path.resolve(root),
    copy = path.resolve(second);
  if (base === copy || copy.startsWith(base + path.sep) || base.startsWith(copy + path.sep))
    throw Error("La segunda copia requiere otra ubicación independiente.");
  await mkdir(base, { recursive: true });
  await mkdir(copy, { recursive: true });
  const temp = await mkdtemp(path.join(base, ".plain-"));
  const name = `secure-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`;
  const bundle = within(base, path.join(base, name));
  await mkdir(bundle);
  try {
    const dump = await backupDatabase(url, temp, options);
    const files = [
      { source: dump, name: "database.dump" },
      { source: dump + ".json", name: "database.dump.json" },
    ];
    try {
      if ((await lstat(uploads)).isSymbolicLink()) throw Error("Ruta externa inválida.");
      for (const relative of await walk(uploads))
        files.push({ source: path.join(uploads, relative), name: `uploads/${relative.split(path.sep).join("/")}` });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    const manifest = [];
    for (const [i, file] of files.entries()) {
      const encrypted = `${i}.enc`;
      await encryptFile(file.source, path.join(bundle, encrypted), key);
      manifest.push({ name: file.name, file: encrypted, sha256: await digest(file.source) });
    }
    await writeFile(
      path.join(temp, "manifest.json"),
      JSON.stringify({ version: 1, createdAt: new Date().toISOString(), files: manifest }),
    );
    await encryptFile(path.join(temp, "manifest.json"), path.join(bundle, "manifest.enc"), key);
    await cp(bundle, path.join(copy, name), { recursive: true, errorOnExist: true, force: false });
    for (const file of await readdir(bundle))
      if ((await digest(path.join(bundle, file))) !== (await digest(path.join(copy, name, file))))
        throw Error("La segunda copia no coincide.");
    await writeFile(path.join(bundle, "COMPLETE"), "verified-copy\n");
    await writeFile(path.join(copy, name, "COMPLETE"), "verified-copy\n");
    return bundle;
  } finally {
    await rm(within(base, temp), { recursive: true, force: true });
  }
}
export async function restoreSecure(url: string, bundle: string, target: string, key: Buffer, outputRoot: string) {
  if (!/^mastergym_restore_[a-z0-9_]{1,40}$/.test(target)) throw Error("Solo destinos nuevos mastergym_restore_*.");
  const root = path.resolve(outputRoot);
  await mkdir(root, { recursive: true });
  const temp = await mkdtemp(path.join(root, ".restore-"));
  try {
    await decryptFile(path.join(bundle, "manifest.enc"), path.join(temp, "manifest.json"), key);
    const manifest = JSON.parse(await readFile(path.join(temp, "manifest.json"), "utf8"));
    if (manifest.version !== 1 || !Array.isArray(manifest.files) || manifest.files.length > 100000)
      throw Error("Manifiesto inválido.");
    for (const file of manifest.files) {
      if (
        typeof file.name !== "string" ||
        !/^(database\.dump(\.json)?|uploads\/[^\\]+)$/.test(file.name) ||
        !/^\d+\.enc$/.test(file.file)
      )
        throw Error("Entrada inválida.");
      const dest = within(temp, path.join(temp, file.name));
      await mkdir(path.dirname(dest), { recursive: true });
      await decryptFile(path.join(bundle, file.file), dest, key);
      if ((await digest(dest)) !== file.sha256) throw Error("Contenido alterado.");
    }
    await restoreNewDatabase(url, path.join(temp, "database.dump"), target);
    const external = path.join(temp, "uploads");
    try {
      await stat(external);
      const dest = within(root, path.join(root, target));
      await mkdir(dest);
      await cp(external, path.join(dest, "uploads"), { recursive: true, errorOnExist: true, force: false });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    return target;
  } finally {
    await rm(within(root, temp), { recursive: true, force: true });
  }
}
export async function retainBackups(root: string, days: number) {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw Error("Retención inválida.");
  const entries = (await readdir(root, { withFileTypes: true }))
    .filter((e) => e.isDirectory() && !e.isSymbolicLink() && /^secure-[0-9TZ-]+-[a-f0-9]{8}$/.test(e.name))
    .map((e) => e.name)
    .sort()
    .reverse();
  for (const name of entries.slice(3)) {
    const dir = within(root, path.join(root, name));
    try {
      const info = await stat(path.join(dir, "COMPLETE"));
      if (info.mtimeMs < Date.now() - days * 86400000) await rm(dir, { recursive: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const mode = process.argv[2];
  const { config } = await import("dotenv");
  // La nube usa su propio archivo privado; restaurar puede tomar de él la clave sin tocar DATABASE_URL.
  if (mode !== "cloud") config({ quiet: true });
  if (mode === "cloud" || mode === "restore") config({ path: ".env.backup", quiet: true });
  const cloud = mode === "cloud";
  const root = path.resolve("backups", cloud ? "cloud" : ".");
  await mkdir(root, { recursive: true });
  try {
    const url = cloud ? process.env.BACKUP_DATABASE_URL : process.env.DATABASE_URL,
      keyFile = process.env.BACKUP_KEY_FILE,
      second = process.env.BACKUP_SECONDARY_DIR;
    if (!url || !keyFile) throw Error();
    const key = Buffer.from((await readFile(keyFile, "utf8")).trim(), "hex");
    if (key.length !== 32) throw Error();
    if (mode === "restore") {
      if (!process.argv[3] || !process.argv[4]) throw Error();
      await restoreSecure(url, path.resolve(process.argv[3]), process.argv[4], key, path.join(root, "restored"));
      console.log("Restauración en base nueva completada; archivos externos separados en backups/restored.");
    } else {
      if (!second) throw Error();
      const copy = cloud ? path.join(second, "cloud") : second;
      // En la nube todo vive en la base: la carpeta local uploads pertenece a otra instalación.
      await secureBackup(url, root, copy, key, cloud ? path.join(root, "sin-archivos") : undefined, { cloud });
      const days = Number(process.env.BACKUP_RETENTION_DAYS ?? 14);
      await retainBackups(root, days);
      await retainBackups(copy, days);
      await writeFile(path.join(root, "status.json"), JSON.stringify({ ok: true, at: new Date().toISOString() }));
      console.log("Respaldo cifrado y segunda copia verificados.");
    }
  } catch {
    await writeFile(path.join(root, "status.json"), JSON.stringify({ ok: false, at: new Date().toISOString() }));
    console.error(
      "Respaldo/restauración incompleto. Revisa configuración privada, clave, segunda copia y espacio. No se muestran secretos.",
    );
    process.exitCode = 1;
  }
}
