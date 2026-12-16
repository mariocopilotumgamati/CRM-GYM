"use client";

import { useActionState } from "react";
import { memberLoginAction } from "@/app/socio/actions";
import { Button } from "@/components/ui/button";

export function MemberPortalLoginForm() {
  const [state, action, pending] = useActionState(memberLoginAction, {});
  return (
    <form action={action} className="record-form">
      <label className="form-field">
        <span>Identificador del gimnasio</span>
        <input className="input" name="gymSlug" autoComplete="organization" required maxLength={80} />
      </label>
      <label className="form-field">
        <span>Código de socio</span>
        <input className="input" name="customerCode" autoComplete="username" required maxLength={30} />
      </label>
      <label className="form-field">
        <span>Contraseña</span>
        <input
          className="input"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      {state.error && (
        <p role="alert" className="form-error">
          {state.error}
        </p>
      )}
      <Button disabled={pending}>{pending ? "Ingresando…" : "Ingresar al portal"}</Button>
    </form>
  );
}
