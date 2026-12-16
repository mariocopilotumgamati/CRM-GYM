import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
try {
  const target = process.argv[2];
  if (!target || !path.isAbsolute(target)) throw Error();
  const resolved = path.resolve(target),
    project = path.resolve(".");
  if (resolved.startsWith(project + path.sep)) throw Error();
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  console.log(
    "Clave creada fuera del proyecto, sin sobrescribir. Guarda una copia privada separada; no compartas su contenido en chats ni Git.",
  );
} catch {
  console.error("No se creó la clave: indica un archivo absoluto nuevo, fuera del proyecto y de los respaldos.");
  process.exitCode = 1;
}
