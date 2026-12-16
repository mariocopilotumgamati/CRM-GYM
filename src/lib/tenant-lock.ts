import "server-only";
import { AppError } from "@/lib/errors";

type RawExecutor = { $executeRaw: (query: TemplateStringsArray, ...values: unknown[]) => PromiseLike<number> };

/** Espera máxima por el candado del gimnasio: más allá, la operación se rechaza y puede reintentarse con la misma clave. */
export const GYM_LOCK_TIMEOUT = "4s";

const isLockTimeout = (error: unknown) => {
  const text = `${(error as { code?: unknown })?.code ?? ""} ${JSON.stringify((error as { meta?: unknown })?.meta ?? {})} ${(error as Error)?.message ?? ""}`;
  return text.includes("55P03") || /lock timeout/i.test(text);
};

/**
 * Candado transaccional del gimnasio: serializa dinero, stock, credenciales y membresías del mismo tenant.
 * Con `lock_timeout` una operación lenta ya no deja a las demás esperando hasta agotar el pool de conexiones.
 */
export async function lockGym(tx: RawExecutor, gymId: string) {
  await tx.$executeRaw`SELECT set_config('lock_timeout', ${GYM_LOCK_TIMEOUT}, true)`;
  try {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${gymId}, 0))`;
  } catch (error) {
    if (isLockTimeout(error))
      throw new AppError(
        "BUSY",
        "El gimnasio está terminando otra operación. Intenta de nuevo en unos segundos; no se duplicará.",
        503,
      );
    throw error;
  }
}
