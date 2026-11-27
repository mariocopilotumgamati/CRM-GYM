import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";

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
      max: 5,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
    });
    globalDb.masterGymDb = new PrismaClient({ adapter, log: [] });
  }
  return globalDb.masterGymDb;
}
