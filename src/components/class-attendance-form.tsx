"use client";

import { useActionState } from "react";
import { recordClassAttendanceAction } from "@/app/(workspace)/member-portal-actions";
import { Button } from "@/components/ui/button";

export function ClassAttendanceForm({
  reservationId,
  attendance,
}: {
  reservationId: string;
  attendance: "ATTENDED" | "NO_SHOW";
}) {
  const [state, action, pending] = useActionState(recordClassAttendanceAction, {});
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="reservationId" value={reservationId} />
      <input type="hidden" name="attendance" value={attendance} />
      {state.error && (
        <span role="alert" className="form-error">
          {state.error}
        </span>
      )}
      <Button size="sm" variant="outline" disabled={pending}>
        {attendance === "ATTENDED" ? "Marcar asistencia" : "Marcar ausencia"}
      </Button>
    </form>
  );
}
