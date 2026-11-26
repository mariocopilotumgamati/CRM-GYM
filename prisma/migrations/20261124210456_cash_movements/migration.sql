-- CreateTable
CREATE TABLE "CashMovement" (
    "id" TEXT NOT NULL,
    "gymId" TEXT NOT NULL,
    "cashShiftId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "requestKey" UUID NOT NULL,
    "type" VARCHAR(10) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CashMovement_requestKey_key" ON "CashMovement"("requestKey");

-- CreateIndex
CREATE INDEX "CashMovement_gymId_cashShiftId_createdAt_idx" ON "CashMovement"("gymId", "cashShiftId", "createdAt");

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_cashShiftId_gymId_fkey" FOREIGN KEY ("cashShiftId", "gymId") REFERENCES "CashShift"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_actorId_gymId_fkey" FOREIGN KEY ("actorId", "gymId") REFERENCES "User"("id", "gymId") ON DELETE RESTRICT ON UPDATE CASCADE;
