import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hashPassword } from "@/lib/security/password";
import type { AuthContext } from "@/lib/auth/types";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

const password = z
  .string()
  .min(12)
  .max(128)
  .refine((v) => !/[\r\n]/.test(v));
const inputSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("create"),
    name: z.string().trim().min(1).max(120),
    email: z
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),
    role: z.enum(["ADMIN", "STAFF"]),
    password,
  }),
  z.object({
    mode: z.literal("edit"),
    id: z.string().min(1),
    updatedAt: z.iso.datetime(),
    name: z.string().trim().min(1).max(120),
    email: z
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),
    role: z.enum(["ADMIN", "STAFF"]),
    isActive: z.boolean(),
  }),
  z.object({ mode: z.literal("password"), id: z.string().min(1), updatedAt: z.iso.datetime(), password }),
]);
const conflict = () => new AppError("EMPLOYEE_CHANGED", "La cuenta cambió. Recarga Empleados antes de continuar.", 409);
export async function saveEmployee(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN administra empleados.");
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success)
    throw new AppError(
      "EMPLOYEE_INPUT",
      "Revisa nombre, correo, rol y contraseña (12–128 caracteres, sin saltos de línea).",
      400,
    );
  const d = parsed.data;
  const passwordHash = d.mode !== "edit" ? await hashPassword(d.password) : undefined;
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const actor = await tx.user.findFirst({
      where: { id: ctx.user.id, gymId: ctx.gym.id, isActive: true, role: "ADMIN", gym: { isActive: true } },
    });
    if (!actor) throw new AppError("FORBIDDEN", "Tu cuenta ya no tiene permisos administrativos.", 403);
    if (d.mode === "create") {
      const employee = await tx.user.create({
        data: { gymId: ctx.gym.id, name: d.name, email: d.email, role: d.role, passwordHash: passwordHash! },
      });
      await tx.auditLog.create({
        data: {
          gymId: ctx.gym.id,
          actorId: ctx.user.id,
          action: "EMPLOYEE_CREATED",
          entity: "User",
          entityId: employee.id,
          metadata: { role: d.role },
        },
      });
      return employee.id;
    }
    // El inicio de sesión usa este mismo bloqueo de fila antes de emitir una sesión.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${d.id} AND "gymId"=${ctx.gym.id} FOR UPDATE`;
    const employee = await tx.user.findFirst({ where: { id: d.id, gymId: ctx.gym.id } });
    if (!employee || employee.updatedAt.toISOString() !== d.updatedAt) throw conflict();
    if (d.mode === "edit") {
      if (employee.role === "ADMIN" && employee.isActive && (!d.isActive || d.role !== "ADMIN")) {
        const others = await tx.user.count({
          where: { gymId: ctx.gym.id, isActive: true, role: "ADMIN", id: { not: employee.id } },
        });
        if (!others) throw new AppError("LAST_ADMIN", "Debe quedar al menos un administrador activo.", 409);
      }
      if (
        !d.isActive &&
        (await tx.cashShift.findFirst({ where: { gymId: ctx.gym.id, actorId: employee.id, closedAt: null } }))
      )
        throw new AppError("OPEN_SHIFT", "El empleado debe cerrar su turno de caja antes de desactivarlo.", 409);
      await tx.user.update({
        where: { id: employee.id },
        data: { name: d.name, email: d.email, role: d.role, isActive: d.isActive },
      });
    } else await tx.user.update({ where: { id: employee.id }, data: { passwordHash } });
    // Invalida también las sesiones emitidas justo antes de esta operación.
    await tx.session.deleteMany({ where: { gymId: ctx.gym.id, userId: employee.id } });
    await tx.recoveryCode.deleteMany({ where: { gymId: ctx.gym.id, userId: employee.id } });
    await tx.passkey.deleteMany({ where: { gymId: ctx.gym.id, userId: employee.id } });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: d.mode === "edit" ? "EMPLOYEE_UPDATED" : "EMPLOYEE_PASSWORD_RESET",
        entity: "User",
        entityId: employee.id,
        metadata: d.mode === "edit" ? { role: d.role, isActive: d.isActive } : undefined,
      },
    });
    return employee.id;
  });
}

/** Pantalla Empleados (ADMIN): cuentas del gimnasio que coinciden por nombre o correo. */
export function listEmployees(ctx: AuthContext, q: string) {
  assertAdmin(ctx, "Solo administración gestiona empleados.");
  return getDb().user.findMany({
    where: {
      gymId: ctx.gym.id,
      OR: [
        { name: { contains: q.slice(0, 120), mode: "insensitive" } },
        { email: { contains: q.slice(0, 120), mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, email: true, role: true, isActive: true, updatedAt: true },
    orderBy: { name: "asc" },
    take: 100,
  });
}

/** Personas del gimnasio para el filtro «Empleado» de Reportes. */
export function listEmployeeNames(ctx: AuthContext) {
  return getDb().user.findMany({
    where: { gymId: ctx.gym.id },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}
