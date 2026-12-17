import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { todayGuatemala } from "@/lib/membership-rules";
import { searchWhere } from "@/services/customer-directory";

export type AccessCandidate = {
  code: string;
  name: string;
  /** Vigencia hoy; `days` son los días restantes (inclusive) de la membresía vigente. */
  status: "ACTIVE" | "NONE";
  days: number | null;
  hasPhoto: boolean;
};

/**
 * Búsqueda en vivo de la pantalla de Entrada: clientes activos del gimnasio de la sesión con el estado de su
 * membresía de hoy, para decidir de un vistazo. No devuelve QR, tarjeta ni teléfono.
 */
export async function searchAccessCandidates(ctx: AuthContext, input: unknown): Promise<AccessCandidate[]> {
  const q = z.string().trim().min(2).max(100).parse(input);
  const today = new Date(`${todayGuatemala()}T00:00:00Z`);
  const rows = await getDb().customer.findMany({
    where: { gymId: ctx.gym.id, isActive: true, ...searchWhere(q) },
    select: {
      code: true,
      firstName: true,
      lastName: true,
      photo: { select: { customerId: true } },
      memberships: {
        where: { gymId: ctx.gym.id, status: "ACTIVE", startDate: { lte: today }, endDate: { gte: today } },
        select: { endDate: true },
        orderBy: { endDate: "desc" },
        take: 1,
      },
    },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    take: 8,
  });
  return rows.map((row) => {
    const end = row.memberships[0]?.endDate;
    return {
      code: row.code,
      name: `${row.firstName} ${row.lastName}`,
      status: end ? "ACTIVE" : "NONE",
      days: end ? Math.round((end.getTime() - today.getTime()) / 86400000) + 1 : null,
      hasPhoto: !!row.photo,
    };
  });
}
