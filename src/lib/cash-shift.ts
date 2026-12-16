import "server-only";
import { AppError } from "@/lib/errors";

/** Decisión P1‑9 (14/12/2026): todo cobro en efectivo pertenece al turno abierto de quien lo recibe, para que cuadre en un cierre. */
export const cashShiftRequired = () =>
  new AppError(
    "CASH_SHIFT_REQUIRED",
    "Abre tu turno en Caja antes de cobrar en efectivo. No se registró el cobro.",
    409,
  );

type ShiftReader = {
  cashShift: {
    findFirst: (args: {
      where: { gymId: string; actorId: string; closedAt: null };
      select: { id: true };
    }) => PromiseLike<{ id: string } | null>;
  };
};

/** Turno abierto del empleado (o null). Lectura sin efectos: sirve para avisar en pantalla y para validar. */
export function openShiftOf(db: ShiftReader, gymId: string, actorId: string) {
  return db.cashShift.findFirst({ where: { gymId, actorId, closedAt: null }, select: { id: true } });
}
