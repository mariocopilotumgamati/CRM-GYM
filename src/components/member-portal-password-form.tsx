"use client";

import { useActionState } from "react";
import { changeMemberPasswordAction } from "@/app/socio/actions";
import { Button } from "@/components/ui/button";

export function MemberPortalPasswordForm() {
  const [state, action, pending] = useActionState(changeMemberPasswordAction, {});
  return (
    <form action={action} className="record-form">
      <label className="form-field">
        <span>Contraseña temporal o actual</span>
        <input
          className="input"
          type="password"
          name="currentPassword"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      <label className="form-field">
        <span>Nueva contraseña (mínimo 12 caracteres)</span>
        <input
          className="input"
          type="password"
          name="newPassword"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
        />
      </label>
      {state.error && (
        <p role="alert" className="form-error">
          {state.error}
        </p>
      )}
      <Button disabled={pending}>{pending ? "Actualizando…" : "Cambiar contraseña"}</Button>
    </form>
  );
}
