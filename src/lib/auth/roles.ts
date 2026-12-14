import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";

/** Única comprobación de ADMIN en servicios: mismo código y estado; cada módulo conserva su mensaje. */
export function assertAdmin(ctx: Pick<AuthContext, "user">, message: string): void {
  if (ctx.user.role !== "ADMIN") throw new AppError("FORBIDDEN", message, 403);
}
