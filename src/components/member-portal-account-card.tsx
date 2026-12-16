"use client";

import { useActionState } from "react";
import { provisionMemberPortalAction } from "@/app/(workspace)/member-portal-actions";
import { Button } from "@/components/ui/button";

export function MemberPortalAccountCard({
  customerId,
  available,
  account,
}: {
  customerId: string;
  available: boolean;
  account: { isActive: boolean; mustChangePassword: boolean } | null;
}) {
  const [state, action, pending] = useActionState(provisionMemberPortalAction, {});
  return (
    <section className="card record-card">
      <h2>Portal del socio</h2>
      <p>
        {account
          ? account.isActive
            ? account.mustChangePassword
              ? "Cuenta activa; debe cambiar la contraseña temporal."
              : "Cuenta activa."
            : "Cuenta desactivada."
          : "Aún no tiene cuenta."}
      </p>
      <p>
        Genera o restablece una contraseña temporal. La sesión anterior se revoca y el socio deberá cambiarla al
        ingresar.
      </p>
      {available ? (
        <form action={action} className="record-form">
          <input type="hidden" name="customerId" value={customerId} />
          {state.error && (
            <p role="alert" className="form-error">
              {state.error}
            </p>
          )}
          {state.temporaryPassword && (
            <p className="form-help">
              <strong>Contraseña temporal:</strong> <code>{state.temporaryPassword}</code>
              <br />
              Entrégala al socio por un canal privado. No volverá a mostrarse.
            </p>
          )}
          <Button disabled={pending}>{pending ? "Generando…" : "Generar contraseña temporal"}</Button>
        </form>
      ) : (
        <p>El portal no se puede activar para un socio archivado.</p>
      )}
    </section>
  );
}
