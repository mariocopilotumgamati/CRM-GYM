import Link from "next/link";
import { Lock } from "lucide-react";

/** Aviso cuando se elige efectivo sin turno abierto: el servidor también lo rechaza, esto evita intentar el cobro. */
export function CashShiftNotice() {
  return (
    <p className="form-error" role="status">
      <Lock size={14} aria-hidden="true" /> Para cobrar en efectivo abre tu turno en{" "}
      <Link className="record-link" href="/caja">
        Caja
      </Link>
      . También puedes registrar una transferencia.
    </p>
  );
}
