/**
 * Barrera de publicación: en el build de producción de Vercel, falla si la base no tiene aplicadas todas las
 * migraciones del repositorio. Así Vercel conserva la versión anterior en vez de servir código que pide columnas
 * que aún no existen (incidente del 22/12/2026). No migra nada: aplicar migraciones sigue siendo un paso revisado.
 * Fuera de producción en Vercel no hace nada; `FORCE_MIGRATION_CHECK=1` la ejecuta en local.
 */
import "dotenv/config";
import { readdirSync } from "node:fs";
import path from "node:path";
import pg from "pg";

if (process.env.VERCEL_ENV !== "production" && process.env.FORCE_MIGRATION_CHECK !== "1") process.exit(0);

const local = readdirSync(path.join(process.cwd(), "prisma", "migrations"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("Publicación detenida: falta DATABASE_URL para comprobar las migraciones.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
try {
  await client.connect();
  const { rows } = await client.query<{ migration_name: string }>(
    `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
  );
  const applied = new Set(rows.map((row) => row.migration_name));
  const missing = local.filter((name) => !applied.has(name));
  if (missing.length) {
    console.error(`Publicación detenida: faltan ${missing.length} migraciones en la base de producción:`);
    for (const name of missing) console.error(`  - ${name}`);
    console.error("Respalda la base, aplica las migraciones (npm run db:migrate) y vuelve a publicar.");
    process.exitCode = 1;
  } else console.log(`Migraciones al día en producción (${local.length}).`);
} catch {
  // Sin detalles: un error de conexión puede incluir el host o el usuario.
  console.error("Publicación detenida: no se pudo leer el estado de migraciones de la base de producción.");
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
