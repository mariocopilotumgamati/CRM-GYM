"use server";

import { legacyModulesEnabled, MODULE_DISABLED } from "@/lib/features";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { publicError } from "@/lib/errors";
import { MEMBER_PORTAL_COOKIE, MEMBER_PORTAL_DURATION_SECONDS } from "@/lib/member-portal-tokens";
import { requireMemberPortalSession } from "@/lib/member-portal-session";
import { applicationOrigin, assertSameOrigin } from "@/lib/security/origin";
import {
  authenticateMemberPortal,
  cancelGroupClassReservation,
  changeMemberPortalPassword,
  recordRoutineProgress,
  reserveGroupClass,
  revokeMemberPortalSession,
} from "@/services/member-portal";

export type PortalActionState = { error?: string; success?: string };

export async function memberLoginAction(_state: PortalActionState, form: FormData): Promise<PortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  try {
    assertSameOrigin((await headers()).get("origin"));
    const result = await authenticateMemberPortal({
      gymSlug: form.get("gymSlug"),
      customerCode: form.get("customerCode"),
      password: form.get("password"),
    });
    const jar = await cookies();
    jar.set(MEMBER_PORTAL_COOKIE, result.token, {
      httpOnly: true,
      secure: applicationOrigin().startsWith("https:"),
      sameSite: "strict",
      path: "/socio",
      maxAge: MEMBER_PORTAL_DURATION_SECONDS,
      expires: result.expiresAt,
    });
  } catch (error) {
    if (error instanceof ZodError) return { error: "Revisa los datos ingresados." };
    return { error: publicError(error).error };
  }
  redirect("/socio/rutina");
}

export async function memberLogoutAction() {
  const jar = await cookies();
  const token = jar.get(MEMBER_PORTAL_COOKIE)?.value;
  assertSameOrigin((await headers()).get("origin"));
  if (token) await revokeMemberPortalSession(token);
  jar.delete(MEMBER_PORTAL_COOKIE);
  redirect("/socio/login");
}

export async function changeMemberPasswordAction(
  _state: PortalActionState,
  form: FormData,
): Promise<PortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireMemberPortalSession({ allowPasswordChange: true });
  try {
    assertSameOrigin((await headers()).get("origin"));
    await changeMemberPortalPassword(context, {
      currentPassword: form.get("currentPassword"),
      newPassword: form.get("newPassword"),
    });
  } catch (error) {
    if (error instanceof ZodError) return { error: "La contraseña nueva debe tener entre 12 y 128 caracteres." };
    return { error: publicError(error).error };
  }
  redirect("/socio/rutina");
}

export async function recordProgressAction(_state: PortalActionState, form: FormData): Promise<PortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireMemberPortalSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    await recordRoutineProgress(context, {
      requestKey: form.get("requestKey"),
      routineId: form.get("routineId"),
      exerciseId: form.get("exerciseId"),
      setsCompleted: form.get("setsCompleted"),
      repsCompleted: form.get("repsCompleted"),
      weightKg: form.get("weightKg"),
      note: form.get("note"),
    });
    revalidatePath("/socio/rutina");
  } catch (error) {
    if (error instanceof ZodError) return { error: "Revisa las series, repeticiones, peso y nota." };
    return { error: publicError(error).error };
  }
  return { success: "Avance guardado." };
}

export async function reserveClassAction(_state: PortalActionState, form: FormData): Promise<PortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireMemberPortalSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    await reserveGroupClass(context, { classId: form.get("classId"), requestKey: form.get("requestKey") });
    revalidatePath("/socio/clases");
  } catch (error) {
    if (error instanceof ZodError) return { error: "No se pudo validar la reserva." };
    return { error: publicError(error).error };
  }
  return { success: "Cupo reservado." };
}

export async function cancelClassAction(_state: PortalActionState, form: FormData): Promise<PortalActionState> {
  if (!legacyModulesEnabled()) return { error: MODULE_DISABLED };
  const context = await requireMemberPortalSession();
  try {
    assertSameOrigin((await headers()).get("origin"));
    await cancelGroupClassReservation(context, {
      reservationId: form.get("reservationId"),
      requestKey: form.get("requestKey"),
    });
    revalidatePath("/socio/clases");
  } catch (error) {
    if (error instanceof ZodError) return { error: "No se pudo validar la cancelación." };
    return { error: publicError(error).error };
  }
  return { success: "Reserva cancelada." };
}
