ALTER TABLE "Product" ADD COLUMN "reservedStock" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Product" ADD CONSTRAINT "product_reservation_limits" CHECK ("reservedStock" >= 0 AND "reservedStock" <= stock);
ALTER TABLE "SalePayment"
 ADD COLUMN "reference" VARCHAR(120), ADD COLUMN "evidenceBytes" BYTEA,
 ADD COLUMN "evidenceMimeType" VARCHAR(40), ADD COLUMN "decidedById" TEXT,
 ADD COLUMN "decidedAt" TIMESTAMPTZ(3), ADD COLUMN "rejectionReason" VARCHAR(500);
ALTER TABLE "SalePayment" ADD CONSTRAINT "sale_decider_tenant" FOREIGN KEY ("decidedById", "gymId") REFERENCES "User" (id, "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalePayment" DROP CONSTRAINT "sale_payment_cash_confirmed";
ALTER TABLE "SalePayment" ADD CONSTRAINT "sale_payment_valid" CHECK (
 amount >= 0 AND ((method = 'CASH' AND status = 'CONFIRMED') OR
 (method = 'TRANSFER' AND "cashShiftId" IS NULL AND reference IS NOT NULL AND length(reference) >= 3
 AND "evidenceBytes" IS NOT NULL AND octet_length("evidenceBytes") BETWEEN 1 AND 2097152
 AND "evidenceMimeType" IS NOT NULL AND "evidenceMimeType" IN ('image/png', 'image/jpeg')
 AND ((status = 'PENDING' AND "decidedById" IS NULL AND "decidedAt" IS NULL) OR
 (status IN ('CONFIRMED', 'REJECTED') AND "decidedById" IS NOT NULL AND "decidedAt" IS NOT NULL))
 AND (status <> 'REJECTED' OR ("rejectionReason" IS NOT NULL AND length("rejectionReason") >= 10)))));
