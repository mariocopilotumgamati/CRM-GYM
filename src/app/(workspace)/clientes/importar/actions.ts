"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireRole } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { importCustomers, type ImportRowResult } from "@/services/customer-import";

export type ImportState = {
  error?: string;
  results?: ImportRowResult[];
  summary?: { ok: number; duplicate: number; error: number };
  imported?: number;
  committed?: boolean;
};

export async function importCustomersAction(records: unknown, commit: boolean): Promise<ImportState> {
  const ctx = await requireRole(["ADMIN"]);
  try {
    assertSameOrigin((await headers()).get("origin"));
    const result = await importCustomers(ctx, records, commit);
    if (commit) {
      revalidatePath("/clientes");
      revalidatePath("/dashboard");
    }
    return { ...result, committed: commit };
  } catch (error) {
    if (error instanceof ZodError)
      return { error: error.issues[0]?.message ?? "El archivo no tiene el formato esperado." };
    return { error: publicError(error).error };
  }
}
