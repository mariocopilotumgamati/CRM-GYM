"use server";

import { legacyModulesEnabled, MODULE_DISABLED } from "@/lib/features";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { requireSession } from "@/lib/auth/session";
import { publicError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/security/origin";
import {
  assignTrainingRoutine,
  createGroupClass,
  provisionMemberPortalAccount,
  recordClassAttendance,
} from "@/services/member-portal";

export type WorkspacePortalActionState = { error?: string; success?: string; temporaryPassword?: string };

export async function provisionMemberPortalAction(
  _state: WorkspacePortalActionState,
  form: FormData,
): Promise<WorkspacePortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const result = await provisionMemberPortalAccount(context, { customerId: form.get("customerId") });
    revalidatePath(`/clientes/${result.customerId}`);
    return {
      temporaryPassword: result.temporaryPassword,
      success: "Entrega esta contraseña temporal al socio una sola vez.",
    };
  } catch (error) {
    if (error instanceof ZodError) return { error: "No se pudo validar la cuenta del socio." };
    return { error: publicError(error).error };
  }
}

export async function assignRoutineAction(
  _state: WorkspacePortalActionState,
  form: FormData,
): Promise<WorkspacePortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const exercises = JSON.parse(String(form.get("exercises") ?? "[]"));
    await assignTrainingRoutine(context, {
      customerId: form.get("customerId"),
      requestKey: form.get("requestKey"),
      name: form.get("name"),
      notes: form.get("notes"),
      exercises,
    });
    revalidatePath("/rutinas");
    revalidatePath("/socio/rutina");
    return { success: "Rutina asignada." };
  } catch (error) {
    if (error instanceof ZodError) return { error: "Revisa nombre, cliente y ejercicios de la rutina." };
    if (error instanceof SyntaxError) return { error: "No se pudo leer la lista de ejercicios." };
    return { error: publicError(error).error };
  }
}

export async function createGroupClassAction(
  _state: WorkspacePortalActionState,
  form: FormData,
): Promise<WorkspacePortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    await createGroupClass(context, {
      requestKey: form.get("requestKey"),
      name: form.get("name"),
      description: form.get("description"),
      coachName: form.get("coachName"),
      startsAt: form.get("startsAt"),
      endsAt: form.get("endsAt"),
      capacity: form.get("capacity"),
    });
    revalidatePath("/clases");
    revalidatePath("/socio/clases");
    return { success: "Clase programada." };
  } catch (error) {
    if (error instanceof ZodError) return { error: "Revisa el nombre, horarios, entrenador y cupo." };
    return { error: publicError(error).error };
  }
}

export async function recordClassAttendanceAction(
  _state: WorkspacePortalActionState,
  form: FormData,
): Promise<WorkspacePortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    const reservationId = String(form.get("reservationId") ?? "");
    await recordClassAttendance(context, {
      reservationId,
      attendance: form.get("attendance"),
    });
    revalidatePath("/clases");
    revalidatePath("/clases/[id]", "page");
    return { success: "Asistencia de la clase actualizada." };
  } catch (error) {
    if (error instanceof ZodError) return { error: "No se pudo validar el registro de asistencia." };
    return { error: publicError(error).error };
  }
}
