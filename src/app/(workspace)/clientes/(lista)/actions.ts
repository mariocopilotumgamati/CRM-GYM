"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/origin";
import { publicError } from "@/lib/errors";
import { archiveCustomers } from "@/services/customers";

export async function archiveCustomersAction(input: unknown): Promise<{ archived?: number; error?: string }> {
  const ctx = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const archived = await archiveCustomers(ctx, input);
    revalidatePath("/clientes");
    return { archived };
  } catch (error) {
    return { error: publicError(error).error };
  }
}
