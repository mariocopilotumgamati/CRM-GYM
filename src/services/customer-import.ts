import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { normalizeBirthDate } from "@/lib/csv";
import { customerSchema } from "@/lib/membership-rules";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

export const MAX_IMPORT_ROWS = 1000;
export type ImportRowResult = { line: number; name: string; status: "ok" | "duplicate" | "error"; reason?: string };

const recordSchema = z.object({
  firstName: z.string().max(200),
  lastName: z.string().max(200),
  phone: z.string().max(60),
  whatsapp: z.string().max(60),
  birthDate: z.string().max(40),
  notes: z.string().max(4000),
});
const key = (first: string, last: string) => `${first.trim().toLowerCase()}|${last.trim().toLowerCase()}`;

/**
 * Importa solo socios (sin membresías ni cobros). Sin `commit` valida y simula. Los duplicados por
 * teléfono o nombre (en la base o dentro del archivo) se omiten; el consentimiento de WhatsApp nunca se asume.
 */
export async function importCustomers(ctx: AuthContext, input: unknown, commit: boolean) {
  assertAdmin(ctx, "No tienes permiso para esta operación.");
  const records = z
    .array(recordSchema)
    .min(1, "El archivo no tiene filas.")
    .max(MAX_IMPORT_ROWS, `Máximo ${MAX_IMPORT_ROWS} filas por importación.`)
    .parse(input);
  const db = getDb();
  const existing = await db.customer.findMany({
    where: { gymId: ctx.gym.id },
    select: { phone: true, firstName: true, lastName: true },
  });
  const phones = new Set(existing.map((c) => c.phone));
  const names = new Set(existing.map((c) => key(c.firstName, c.lastName)));
  const results: ImportRowResult[] = [];
  const valid: { data: ReturnType<typeof customerSchema.parse>; line: number }[] = [];
  records.forEach((record, i) => {
    const line = i + 2;
    const name = `${record.firstName} ${record.lastName}`.trim() || "(sin nombre)";
    const parsed = customerSchema.safeParse({
      ...record,
      birthDate: normalizeBirthDate(record.birthDate),
      middleName: "",
      secondLastName: "",
      communicationConsent: false,
      allowDuplicate: false,
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      const labels: Record<string, string> = {
        firstName: "falta el nombre",
        lastName: "falta el apellido",
        phone: "teléfono inválido (8 a 15 dígitos)",
        whatsapp: "WhatsApp inválido (8 dígitos o + y código de país)",
        birthDate: "fecha de nacimiento inválida (usa DD/MM/AAAA)",
        notes: "notas demasiado largas",
      };
      results.push({ line, name, status: "error", reason: labels[String(field)] ?? "datos inválidos" });
      return;
    }
    const d = parsed.data,
      nameKey = key(d.firstName, d.lastName);
    if (phones.has(d.phone) || names.has(nameKey)) {
      results.push({ line, name, status: "duplicate", reason: "ya existe un socio con ese teléfono o nombre" });
      return;
    }
    phones.add(d.phone);
    names.add(nameKey);
    results.push({ line, name, status: "ok" });
    valid.push({ data: d, line });
  });
  const summary = {
    ok: valid.length,
    duplicate: results.filter((r) => r.status === "duplicate").length,
    error: results.filter((r) => r.status === "error").length,
  };
  if (!commit || !valid.length) return { results, summary, imported: 0 };
  await db.$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    await tx.customer.createMany({
      data: valid.map(({ data: d }) => ({
        firstName: d.firstName,
        middleName: "",
        lastName: d.lastName,
        secondLastName: "",
        phone: d.phone,
        whatsapp: d.whatsapp,
        notes: d.notes,
        communicationConsent: false,
        birthDate: d.birthDate ? new Date(`${d.birthDate}T00:00:00Z`) : null,
        gymId: ctx.gym.id,
        code: `MG-${randomBytes(6).toString("hex").toUpperCase()}`,
        qrToken: randomBytes(32).toString("base64url"),
        qrVersion: 1,
      })),
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "CUSTOMERS_IMPORTED",
        entity: "Customer",
        entityId: ctx.gym.id,
        metadata: { imported: valid.length, duplicates: summary.duplicate, errors: summary.error },
      },
    });
  });
  return { results, summary, imported: valid.length };
}
