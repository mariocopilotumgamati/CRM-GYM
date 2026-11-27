-- Original payments, evidence, receipts and closed shifts are not rewritten.
CREATE UNIQUE INDEX "SalePayment_id_gymId_key" ON "SalePayment" (id, "gymId");
CREATE UNIQUE INDEX "SaleItem_id_gymId_key" ON "SaleItem" (id, "gymId");
CREATE TABLE "Compensation" (
 "id" TEXT PRIMARY KEY,
 "gymId" TEXT NOT NULL REFERENCES "Gym"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "actorId" TEXT NOT NULL,
 "paymentId" TEXT,
 "salePaymentId" TEXT,
 "cashShiftId" TEXT,
 "kind" VARCHAR(10) NOT NULL,
 "amount" DECIMAL(12,2) NOT NULL,
 "method" "PaymentMethod" NOT NULL,
 "reason" VARCHAR(500) NOT NULL,
 "reference" VARCHAR(120),
 "requestKey" UUID NOT NULL UNIQUE,
 "fingerprint" CHAR(64) NOT NULL,
 "revision" INTEGER NOT NULL,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE (id, "gymId"), UNIQUE ("paymentId", revision), UNIQUE ("salePaymentId", revision),
 FOREIGN KEY ("actorId", "gymId") REFERENCES "User"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("paymentId", "gymId") REFERENCES "Payment"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("salePaymentId", "gymId") REFERENCES "SalePayment"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("cashShiftId", "gymId") REFERENCES "CashShift"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "compensation_source" CHECK (("paymentId" IS NOT NULL)::int + ("salePaymentId" IS NOT NULL)::int = 1),
 CONSTRAINT "compensation_limits" CHECK (kind IN ('VOID','REFUND') AND amount >= 0 AND (kind = 'VOID' OR amount > 0) AND revision >= 0 AND length(trim(reason)) >= 10),
 CONSTRAINT "compensation_settlement" CHECK (
   (method = 'CASH' AND (amount = 0 OR "cashShiftId" IS NOT NULL)) OR
   (method = 'TRANSFER' AND "cashShiftId" IS NULL AND reference IS NOT NULL AND length(trim(reference)) >= 3)
 )
);
CREATE INDEX "Compensation_gymId_createdAt_idx" ON "Compensation"("gymId", "createdAt");
CREATE INDEX "Compensation_gymId_cashShiftId_idx" ON "Compensation"("gymId", "cashShiftId");
CREATE TABLE "CompensationItem" (
 "id" TEXT PRIMARY KEY,
 "gymId" TEXT NOT NULL,
 "compensationId" TEXT NOT NULL,
 "saleItemId" TEXT NOT NULL,
 "quantity" INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10000),
 "restock" BOOLEAN NOT NULL,
 UNIQUE ("compensationId", "saleItemId"),
 FOREIGN KEY ("compensationId", "gymId") REFERENCES "Compensation"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("saleItemId", "gymId") REFERENCES "SaleItem"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE
);
ALTER TABLE "InventoryMovement" ADD COLUMN "compensationId" TEXT;
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_compensationId_gymId_fkey"
 FOREIGN KEY ("compensationId", "gymId") REFERENCES "Compensation"(id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- These ledger entries are append-only, including their inventory details.
CREATE FUNCTION reject_compensation_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Compensation ledger is immutable';
END;
$$;
CREATE TRIGGER compensation_immutable BEFORE UPDATE OR DELETE ON "Compensation"
 FOR EACH ROW EXECUTE FUNCTION reject_compensation_mutation();
CREATE TRIGGER compensation_item_immutable BEFORE UPDATE OR DELETE ON "CompensationItem"
 FOR EACH ROW EXECUTE FUNCTION reject_compensation_mutation();
