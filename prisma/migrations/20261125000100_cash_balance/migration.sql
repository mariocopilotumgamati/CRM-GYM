-- Los retiros legítimos pueden reducir el esperado por debajo del fondo inicial.
-- Mantiene el saldo no negativo y las invariantes del cierre sin reescribir históricos.
ALTER TABLE "CashShift"
  DROP CONSTRAINT "cash_state",
  ADD CONSTRAINT "cash_state" CHECK (
    opening >= 0 AND (
      ("closedAt" IS NULL AND expected IS NULL AND counted IS NULL AND difference IS NULL)
      OR ("closedAt" IS NOT NULL AND expected IS NOT NULL AND counted IS NOT NULL
          AND difference IS NOT NULL AND counted >= 0 AND expected >= 0
          AND difference = counted - expected AND "closedAt" >= "openedAt")
    )
  );

-- Preserva movimientos históricos de monto cero y exige montos positivos en escrituras nuevas.
ALTER TABLE "CashMovement" ADD CONSTRAINT "cash_movement_positive" CHECK (amount > 0) NOT VALID;
