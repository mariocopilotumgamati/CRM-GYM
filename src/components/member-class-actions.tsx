"use client";

import { useActionState } from "react";
import { cancelClassAction, reserveClassAction } from "@/app/socio/actions";
import { Button } from "@/components/ui/button";

export function MemberClassActions({
  classId,
  reservationId,
  requestKey,
}: {
  classId: string;
  reservationId?: string;
  requestKey: string;
}) {
  const [state, action, pending] = useActionState(reservationId ? cancelClassAction : reserveClassAction, {});
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="requestKey" value={requestKey} />
      {reservationId ? (
        <input type="hidden" name="reservationId" value={reservationId} />
      ) : (
        <input type="hidden" name="classId" value={classId} />
      )}
      {state.error && (
        <p role="alert" className="form-error">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="form-help">
          {state.success}
        </p>
      )}
      <Button disabled={pending} variant={reservationId ? "outline" : "default"}>
        {pending ? "Procesando…" : reservationId ? "Cancelar reserva" : "Reservar cupo"}
      </Button>
    </form>
  );
}
