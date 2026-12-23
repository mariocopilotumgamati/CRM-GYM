import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

/**
 * Leer `Gym` sin `select` trae todas sus columnas: si una columna nueva no está migrada en producción, falla la
 * sesión de todos (22/12/2026). Esta barrera exige columnas explícitas al leer el gimnasio.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (name === "generated") return [];
    return statSync(full).isDirectory() ? files(full) : /\.tsx?$/.test(name) ? [full] : [];
  });
}

test("ninguna lectura de Gym trae todas sus columnas", () => {
  const problems: string[] = [];
  for (const file of files("src")) {
    const text = readFileSync(file, "utf8");
    if (/\bgym:\s*true\b/.test(text)) problems.push(`${file}: include { gym: true }`);
    for (const match of text.matchAll(
      /\.gym\.(findFirst|findUnique|findMany|findFirstOrThrow|findUniqueOrThrow)\(\{/g,
    )) {
      // El objeto de la consulta termina en el primer «});» posterior; debe contener select.
      const body = text.slice(match.index!, text.indexOf("});", match.index!));
      if (!/\bselect\s*:/.test(body)) problems.push(`${file}: ${match[0]} sin select`);
    }
  }
  assert.deepEqual(problems, []);
});
