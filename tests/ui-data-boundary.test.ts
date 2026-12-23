import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/**
 * La interfaz solo presenta (CODE_STYLE.md): páginas, layouts, acciones y componentes leen datos a través de
 * `src/services/`, donde se verifican rol y gimnasio. Las rutas de API y los archivos de metadatos (sitemap,
 * robots) quedan fuera: responden directamente y tienen su propia verificación.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "api" ? [] : files(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

test("páginas y componentes no consultan la base directamente", () => {
  const allowed = new Set([path.join("src", "app", "sitemap.ts")]);
  const offenders = [...files(path.join("src", "app")), ...files(path.join("src", "components"))].filter(
    (file) => !allowed.has(file) && /from "@\/lib\/db"|\bgetDb\(/.test(readFileSync(file, "utf8")),
  );
  assert.deepEqual(offenders, []);
});
