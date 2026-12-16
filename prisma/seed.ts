import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/security/password";
import { loginSchema, newPasswordSchema } from "../src/lib/auth/validation";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL en .env.");
  const gymSlug = process.env.GYM_SLUG ?? "master-gym";
  const gymName = (process.env.GYM_NAME ?? "MASTER GYM").trim();
  if (!gymName || gymName.length > 120) throw new Error("GYM_NAME debe contener entre 1 y 120 caracteres.");
  const admin = loginSchema.safeParse({
    gymSlug,
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
  });
  if (!admin.success || !newPasswordSchema.safeParse(admin.data?.password).success) {
    throw new Error(
      "Configura SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD (12 a 128 caracteres) y un GYM_SLUG válido en .env.",
    );
  }
  let staff: { email: string; password: string } | undefined;
  if (process.env.SEED_STAFF_PASSWORD) {
    const parsed = loginSchema.safeParse({
      gymSlug,
      email: process.env.SEED_STAFF_EMAIL,
      password: process.env.SEED_STAFF_PASSWORD,
    });
    if (!parsed.success || !newPasswordSchema.safeParse(parsed.data?.password).success) {
      throw new Error(
        "Configura ambos valores SEED_STAFF_EMAIL y SEED_STAFF_PASSWORD (12 a 128 caracteres), o deja ambos vacíos.",
      );
    }
    if (parsed.data.email === admin.data.email) throw new Error("Los correos ADMIN y STAFF deben ser diferentes.");
    staff = parsed.data;
  }
  const adminHash = await hashPassword(admin.data.password);
  const staffHash = staff ? await hashPassword(staff.password) : undefined;
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 5000 }),
    log: [],
  });
  try {
    await db.$transaction(async (tx) => {
      const gym = await tx.gym.upsert({
        where: { slug: gymSlug },
        create: { slug: gymSlug, name: gymName },
        update: {},
      });
      const adminUser = await tx.user.upsert({
        where: { gymId_email: { gymId: gym.id, email: admin.data.email } },
        create: {
          gymId: gym.id,
          email: admin.data.email,
          name: "Administrador",
          role: "ADMIN",
          passwordHash: adminHash,
        },
        update: {},
      });
      if (staff && staffHash) {
        await tx.user.upsert({
          where: { gymId_email: { gymId: gym.id, email: staff.email } },
          create: { gymId: gym.id, email: staff.email, name: "Recepción", role: "STAFF", passwordHash: staffHash },
          update: {},
        });
      }
      await tx.auditLog.create({
        data: { gymId: gym.id, actorId: adminUser.id, action: "SYSTEM_SEED", entity: "Gym", entityId: gym.id },
      });
    });
    console.log(
      "Gimnasio y usuarios iniciales preparados. Las cuentas existentes conservaron sus credenciales y permisos.",
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Only validation messages produced above are safe; database exceptions can contain credentials.
  if (
    error instanceof Error &&
    (error.message.startsWith("Configura ") ||
      error.message.startsWith("GYM_NAME ") ||
      error.message.startsWith("Los correos "))
  ) {
    console.error(error.message);
  } else {
    console.error("No se pudo completar el seed. Verifica conexión, permisos y migraciones de PostgreSQL.");
  }
  process.exitCode = 1;
});
