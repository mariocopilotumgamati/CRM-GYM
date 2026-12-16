import "server-only";
import { AppError } from "@/lib/errors";
import { Prisma } from "@/generated/prisma/client";

type RawExecutor = { $executeRaw: (query: TemplateStringsArray, ...values: unknown[]) => PromiseLike<number> };
type CheckInExecutor = RawExecutor & { $queryRaw: <T>(query: Prisma.Sql) => PromiseLike<T> };

/** Espera máxima por un candado: más allá, la operación se rechaza y puede reintentarse con la misma clave. */
export const GYM_LOCK_TIMEOUT = "4s";

const isLockTimeout = (error: unknown) => {
  const text = `${(error as { code?: unknown })?.code ?? ""} ${JSON.stringify((error as { meta?: unknown })?.meta ?? {})} ${(error as Error)?.message ?? ""}`;
  return text.includes("55P03") || /lock timeout/i.test(text);
};

/** Aplica `lock_timeout` solo a esta transacción y traduce la espera agotada a un error claro y reintentable. */
async function bounded<T>(tx: RawExecutor, message: string, acquire: () => PromiseLike<T>) {
  await tx.$executeRaw`SELECT set_config('lock_timeout', ${GYM_LOCK_TIMEOUT}, true)`;
  try {
    return await acquire();
  } catch (error) {
    if (isLockTimeout(error)) throw new AppError("BUSY", message, 503);
    throw error;
  }
}

/**
 * Candado transaccional del gimnasio: serializa dinero, stock, credenciales y membresías del mismo tenant.
 * Con `lock_timeout` una operación lenta ya no deja a las demás esperando hasta agotar el pool de conexiones.
 */
export async function lockGym(tx: RawExecutor, gymId: string) {
  await bounded(
    tx,
    "El gimnasio está terminando otra operación. Intenta de nuevo en unos segundos; no se duplicará.",
    () => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${gymId}, 0))`,
  );
}

/**
 * Candados de una entrada, sin el candado del gimnasio: la clave de la solicitud, la fila del socio y sus membresías.
 * Así una venta o un cierre lento no detiene la puerta, pero la entrada sí espera a quien esté cambiando la
 * credencial, el archivo o la membresía de ese socio y decide con el estado ya confirmado (READ COMMITTED).
 * `match` identifica al socio (QR, tarjeta o código). Devuelve su id, o null si no hay un socio activo que coincida.
 */
export async function lockCheckIn(tx: CheckInExecutor, gymId: string, requestKey: string, match: Prisma.Sql) {
  return bounded(
    tx,
    "Se están actualizando los datos de este socio. Vuelve a registrar la entrada en unos segundos.",
    async () => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${requestKey}, 0))`;
      const [customer] = await tx.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM "Customer" WHERE "gymId" = ${gymId} AND "isActive" AND ${match} FOR NO KEY UPDATE`,
      );
      if (!customer) return null;
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM "Membership" WHERE "gymId" = ${gymId} AND "customerId" = ${customer.id} ORDER BY id FOR SHARE`,
      );
      return customer.id;
    },
  );
}
