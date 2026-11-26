-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "cashShiftId" TEXT;

-- AlterTable
ALTER TABLE "SalePayment" ADD COLUMN     "cashShiftId" TEXT;

-- CreateTable
CREATE TABLE "CashShift" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "opening" DECIMAL(12,2) NOT NULL,
    "expected" DECIMAL(12,2),
    "counted" DECIMAL(12,2),
    "difference" DECIMAL(12,2),
    "note" VARCHAR(500),
    "openedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMPTZ(3),

    CONSTRAINT "CashShift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CashShift_requestKey_key" ON "CashShift"("requestKey");

-- CreateIndex
CREATE INDEX "CashShift_gymId_actorId_openedAt_idx" ON "CashShift"("gymId", "actorId", "openedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CashShift_id_gymId_key" ON "CashShift"("id", "gymId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_cashShiftId_gymId_fkey" FOREIGN KEY ("cashShiftId", "gymId") REFERENCES "CashShift"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_cashShiftId_gymId_fkey" FOREIGN KEY ("cashShiftId", "gymId") REFERENCES "CashShift"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashShift" ADD CONSTRAINT "CashShift_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashShift" ADD CONSTRAINT "CashShift_actorId_gymId_fkey" FOREIGN KEY ("actorId", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "cash_one_open_per_employee" ON "CashShift" ("gymId","actorId") WHERE "closedAt" IS NULL;
ALTER TABLE "CashShift" ADD CONSTRAINT "cash_state" CHECK (opening >= 0 AND (("closedAt" IS NULL AND expected IS NULL AND counted IS NULL AND difference IS NULL) OR ("closedAt" IS NOT NULL AND expected IS NOT NULL AND counted IS NOT NULL AND difference IS NOT NULL AND counted >= 0 AND expected >= opening AND difference = counted - expected AND "closedAt" >= "openedAt")));
