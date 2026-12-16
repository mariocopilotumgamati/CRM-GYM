import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";

/**
 * Conexiones por proceso: DATABASE_POOL_MAX (2–30). Por omisión 10 en un servidor propio y 5 en Vercel,
 * donde cada función abre su propio pool y el límite real lo pone PostgreSQL o su pooler.
 */
export function poolSize(
  env: { DATABASE_POOL_MAX?: string; VERCEL?: string; [name: string]: string | undefined } = process.env,
) {
  const requested = Number(env.DATABASE_POOL_MAX);
  if (Number.isInteger(requested) && requested > 0) return Math.min(30, Math.max(2, requested));
  return env.VERCEL === "1" ? 5 : 10;
}

const globalDb = globalThis as unknown as { masterGymDb?: PrismaClient };

export function getDb(): PrismaClient {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new AppError("DATABASE_NOT_CONFIGURED", "Configura la conexión a PostgreSQL para continuar.", 503);
  }
  if (!globalDb.masterGymDb) {
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      // Prisma serializes timestamp parameters without an offset. Keep the
      // connection in UTC; business dates are converted explicitly to Guatemala.
      options: "-c timezone=UTC",
      max: poolSize(),
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
    });
    globalDb.masterGymDb = new PrismaClient({ adapter, log: [] });
  }
  return globalDb.masterGymDb;
}
