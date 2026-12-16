import "dotenv/config";
import { z } from "zod";
import { getDb } from "../src/lib/db";
import { hashPassword } from "../src/lib/security/password";
import { newPasswordSchema } from "../src/lib/auth/validation";
import { licenseDaysLeft } from "../src/lib/license";
import { civilDate } from "../src/lib/membership-rules";
const db = getDb();
try {
  const [mode, slug, nameOrDate, date] = process.argv.slice(2);
  z.enum(["list", "create", "renew", "suspend", "resume", "reset-admin"]).parse(mode);
  if (mode === "list") {
    const gyms = await db.gym.findMany({
      orderBy: { slug: "asc" },
      select: { slug: true, name: true, isActive: true, licenseUntil: true },
    });
    for (const gym of gyms) {
      const days = licenseDaysLeft(gym.licenseUntil);
      console.log(
        [
          gym.slug,
          gym.name,
          !gym.isActive ? "SUSPENDIDO" : days === 0 ? "VENCIDO" : "ACTIVO",
          days === null ? "sin vencimiento" : `quedan ${days} días`,
        ].join(" | "),
      );
    }
  } else if (mode === "reset-admin") {
    // reset-admin <slug> <correo actual> [correo nuevo]; la contraseña nueva llega por PROVISION_ADMIN_PASSWORD.
    z.string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(80)
      .parse(slug);
    const current = z.string().trim().toLowerCase().email().max(254).parse(nameOrDate);
    const next = date ? z.string().trim().toLowerCase().email().max(254).parse(date) : current;
    const passwordHash = await hashPassword(newPasswordSchema.parse(process.env.PROVISION_ADMIN_PASSWORD));
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`license:${slug}`},0))`;
      const gym = await tx.gym.findUniqueOrThrow({ where: { slug } });
      const admin = await tx.user.findFirstOrThrow({
        where: { gymId: gym.id, email: current, role: "ADMIN", isActive: true },
      });
      await tx.user.update({ where: { id: admin.id }, data: { passwordHash, email: next } });
      await tx.session.deleteMany({ where: { gymId: gym.id, userId: admin.id } });
      await tx.auditLog.create({
        data: {
          gymId: gym.id,
          action: "ADMIN_ACCESS_RESET",
          entity: "User",
          entityId: admin.id,
          metadata: { emailChanged: next !== current, operator: "local-cli" },
        },
      });
    });
    console.log("Acceso del administrador restablecido; sesiones anteriores cerradas.");
  } else {
    z.string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(80)
      .parse(slug);
    const until =
      mode === "create" || mode === "renew"
        ? new Date(
            new Date(`${civilDate.parse(mode === "create" ? date : nameOrDate)}T00:00:00-06:00`).getTime() + 86400000,
          )
        : null;
    if (until && until <= new Date()) throw Error();
    const email = mode === "create" ? z.string().email().max(254).parse(process.env.PROVISION_ADMIN_EMAIL) : null;
    const passwordHash =
      mode === "create" ? await hashPassword(newPasswordSchema.parse(process.env.PROVISION_ADMIN_PASSWORD)) : null;
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`license:${slug}`},0))`;
      const gym = await tx.gym.findUnique({ where: { slug } });
      if (mode === "create") {
        if (gym) throw Error();
        const created = await tx.gym.create({
          data: { slug, name: z.string().trim().min(1).max(120).parse(nameOrDate), licenseUntil: until },
        });
        await tx.user.create({
          data: {
            gymId: created.id,
            email: email!.toLowerCase(),
            name: "Administrador",
            role: "ADMIN",
            passwordHash: passwordHash!,
          },
        });
        await tx.auditLog.create({
          data: {
            gymId: created.id,
            action: "GYM_PROVISIONED",
            entity: "Gym",
            entityId: created.id,
            metadata: { licenseUntil: until!.toISOString(), operator: "local-cli" },
          },
        });
        return;
      }
      if (!gym) throw Error();
      if (mode === "renew" && gym.licenseUntil && until! <= gym.licenseUntil) throw Error();
      if (mode === "resume" && gym.licenseUntil && gym.licenseUntil <= new Date()) throw Error();
      await tx.gym.update({
        where: { id: gym.id },
        data: mode === "renew" ? { licenseUntil: until } : { isActive: mode === "resume" },
      });
      if (mode === "suspend") await tx.session.deleteMany({ where: { gymId: gym.id } });
      await tx.auditLog.create({
        data: {
          gymId: gym.id,
          action: `LICENSE_${mode.toUpperCase()}`,
          entity: "Gym",
          entityId: gym.id,
          metadata: {
            previousUntil: gym.licenseUntil?.toISOString() ?? null,
            until: until?.toISOString() ?? null,
            operator: "local-cli",
          },
        },
      });
    });
    console.log("Operación de gimnasio/licencia persistida. No se borraron datos.");
  }
} catch {
  console.error(
    "Operación no completada. Revisa modo, identificador, vigencia y configuración privada. No se muestran credenciales.",
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
